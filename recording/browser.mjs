export async function controls(page, speed) {
    const pause = (ms) => page.waitForTimeout(ms / speed);
    await page.addInitScript(() => {
        if (window !== top) return;
        document.addEventListener('DOMContentLoaded', () => {
            const pointer = document.createElement('div');
            pointer.dataset.recordingCursor = '';
            pointer.style.cssText =
                'position:fixed;top:0;left:0;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 1px 2px #0006)';
            pointer.innerHTML =
                '<svg width="25" height="31" viewBox="0 0 25 31"><path d="M2 2L22 18L13 18L18 28L13 30L8 20L2 26Z" fill="#141414" stroke="white" stroke-width="1.7" stroke-linejoin="round"/></svg>';
            const position = (x, y) =>
                (pointer.style.transform = 'translate(' + (x - 2) + 'px,' + (y - 2) + 'px)');
            position(...JSON.parse(sessionStorage.annaCursor || '[640,360]'));
            document.body.append(pointer);
            // Popovers are painted above the document, even at the highest z-index.
            document.addEventListener(
                'toggle',
                (e) => {
                    if (e.target.matches('[popover]')) {
                        (e.newState === 'open' ? e.target : document.body).append(pointer);
                    }
                },
                true,
            );
            window.addEventListener('mousemove', (e) => position(e.clientX, e.clientY), true);
            window.addEventListener(
                'mousedown',
                (e) => {
                    sessionStorage.annaCursor = JSON.stringify([e.clientX, e.clientY]);
                    const ring = document.createElement('div');
                    ring.style.cssText =
                        'position:absolute;left:-17px;top:-17px;width:34px;height:34px;border-radius:50%;border:3px solid #2699ff';
                    pointer.append(ring);
                    ring.animate(
                        [
                            { scale: 0.4, opacity: 1 },
                            { scale: 1.6, opacity: 0 },
                        ],
                        350,
                    ).finished.then(() => ring.remove());
                },
                true,
            );
        });
    });
    let x = 640,
        y = 360;
    const find = (target) => (typeof target === 'string' ? page.locator(target).first() : target);
    async function move(target) {
        const el = find(target);
        await el.waitFor({ state: 'visible' });
        // Wait for the browser to finish scrolling the document and any
        // nested pane before Playwright moves the pointer or focuses a field.
        await el.evaluate(async (node) => {
            const box = node.getBoundingClientRect();
            const visible = await new Promise((resolve) => {
                const observer = new IntersectionObserver(([entry]) => {
                    observer.disconnect();
                    resolve(entry.intersectionRatio >= 0.99);
                });
                observer.observe(node);
            });
            if (visible && box.top >= 68 && box.bottom <= innerHeight - 36) return;
            node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
            let last = box,
                still = 0;
            const deadline = performance.now() + 2000;
            while (still < 4 && performance.now() < deadline) {
                await new Promise(requestAnimationFrame);
                const now = node.getBoundingClientRect();
                still = now.top === last.top && now.left === last.left ? still + 1 : 0;
                last = now;
            }
        });
        const box = await el.boundingBox();
        const dx = box.x + box.width / 2 - x,
            dy = box.y + box.height / 2 - y;
        const count = Math.max(1, Math.round((12 + Math.hypot(dx, dy) / 50) / speed));
        for (let i = 1; i <= count; i++) {
            const t = i / count,
                f = t * t * (3 - 2 * t);
            await page.mouse.move(
                x + dx * f,
                y + dy * f + Math.sin(t * Math.PI) * Math.min(36, Math.abs(dx) / 12),
            );
            if (count > 1) await page.waitForTimeout(14);
        }
        x += dx;
        y += dy;
        return el;
    }
    async function click(target) {
        const el = await move(target);
        await el.click({ delay: Math.round(75 / speed) });
        await pause(230);
    }
    async function type(value) {
        const text = String(value);
        if (speed >= 6) {
            // Keep individual keystrokes visible in time-lapse takes.
            return page.keyboard.type(text, { delay: Math.max(0, Math.round(48 / speed) - 2) });
        }
        for (const char of text) {
            if (char === '\n') await page.keyboard.press('Enter');
            else await page.keyboard.type(char);
            await pause(30 + Math.random() * 45 + (/[.,?!]/.test(char) ? 100 : 0));
        }
    }
    async function field(target, value) {
        if (value == null) return;
        const el = find(target);
        const kind = await el.evaluate((node) => node.type);
        if (kind === 'checkbox') {
            if ((await el.isChecked()) !== value) await click(el);
        } else if (kind === 'select-one') {
            await move(el);
            await el.selectOption(String(value));
            await pause(350);
        } else if (['date', 'time'].includes(kind)) {
            await move(el);
            await el.fill(value);
            await pause(420);
        } else {
            await click(el);
            await page.keyboard.press('Control+a');
            await type(value);
        }
    }
    async function upload(target, file) {
        const el = await move(target);
        const chooser = page.waitForEvent('filechooser');
        await el.click();
        await (await chooser).setFiles(file);
        await pause(650);
    }
    async function submit(target) {
        await Promise.all([page.waitForEvent('domcontentloaded'), click(target)]);
        if (await page.locator('body.error-page').count()) throw Error(await page.locator('body').innerText());
        await pause(700);
    }
    return { page, field, click, move, submit, upload, pause, type };
}
