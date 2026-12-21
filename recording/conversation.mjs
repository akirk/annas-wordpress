import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

// Display the same completed calls and results as the app's conversation history.
// Keep result previews folded so the descriptions of the actions stay readable.
async function showTools(page, calls) {
    await page.evaluate((calls) => {
        const chat = window.aiAssistant;
        chat.addToolUseGroup(calls);
        const groups = document.querySelectorAll('#ai-assistant-messages .ai-tool-cards-group');
        const group = groups[groups.length - 1];
        group.querySelectorAll('.ai-action-preview.expanded').forEach((el) => el.classList.remove('expanded'));
        group.open = true;
        group.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, calls);
    const group = page.locator('#ai-assistant-messages .ai-tool-cards-group').last();
    const cards = group.locator('.ai-tool-card');
    if ((await cards.count()) !== calls.length) throw Error('Missing tool cards');
    await cards.first().waitFor({ state: 'visible' });
    await page.waitForTimeout(1000);
    await cards.last().evaluate((el) => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    await page.waitForTimeout(800 + calls.length * 220);
    await group.evaluate((el) => {
        el.open = false;
    });
}

async function showTurn(page, messages, intro) {
    const results = new Map();
    const blocks = [];
    for (const message of messages) {
        if (!Array.isArray(message.content)) continue;
        for (const block of message.content) {
            if (block.type === 'tool_result') results.set(block.tool_use_id, JSON.parse(block.content));
            else if (message.role === 'assistant') blocks.push(block);
        }
    }
    // The introduction was already displayed while WordPress ran the tools.
    if (intro && blocks[0]?.text === intro) blocks.shift();
    let calls = [];
    for (const block of blocks) {
        if (block.type === 'tool_use') {
            if (!results.has(block.id)) throw Error('Missing result for ' + block.id);
            calls.push({ name: block.name, input: block.input, result: results.get(block.id) });
        } else if (block.type === 'text') {
            if (calls.length) {
                await showTools(page, calls);
                calls = [];
            }
            await page.evaluate((text) => {
                window.aiAssistant.addMessage('assistant', text);
                window.aiAssistant.scrollToBottom(true);
            }, block.text);
        }
    }
}

export async function conversation({ page, field, click, pause }, local, story, refs) {
    await page.waitForFunction(() => window.aiAssistant?.addMessage);
    if (story.assistantTheme) {
        await field('#ai-assistant-input', '/theme ' + story.assistantTheme);
        await Promise.all([
            page.waitForEvent('load'),
            page.evaluate((theme) => window.aiAssistant.handleSlashCommand('/theme ' + theme), story.assistantTheme),
        ]);
        await page.waitForFunction(() => window.aiAssistant?.addMessage);
    }
    if (!(await page.locator('#ai-assistant-input').isVisible())) {
        await click('#ai-assistant-link, #ai-assistant-standalone-trigger button');
    }
    // Keep the app's composer and renderer. Supply the story as the provider.
    await page.evaluate(() => {
        const panel = document.querySelector('#ai-assistant-messages');
        panel.style.scrollBehavior = 'smooth';
        panel.replaceChildren();
        window.aiAssistant.sendMessage = function () {
            const input = document.querySelector('#ai-assistant-input');
            window.annaPrompt = input.value;
            this.addMessage('user', input.value);
            input.value = '';
            input.dispatchEvent(new Event('input', { bubbles: true }));
        };
    });
    let messages = [];
    for (const [i, turn] of story.turns.entries()) {
        await field('#ai-assistant-input', turn.prompt);
        await page.keyboard.press('Enter');
        await page.waitForFunction((prompt) => window.annaPrompt === prompt, turn.prompt);
        const render = (text) =>
            page.evaluate((text) => {
                window.aiAssistant.addMessage('assistant', text);
            }, text);
        if (turn.intro) await render(turn.intro);
        const result = JSON.parse(
            execFileSync('php', [...local.php, resolve('recording/turn.php'), new URL(local.url).host], {
                cwd: local.root,
                input: JSON.stringify({
                    turn,
                    refs,
                    messages,
                    title: story.title,
                    last: i === story.turns.length - 1,
                }),
            }),
        );
        Object.assign(refs, result.refs);
        const current = result.messages.slice(messages.length);
        messages = result.messages;
        await pause(900);
        await showTurn(page, current, turn.intro);
        await page.waitForTimeout(1400);
        await pause(2600);
    }
}
