import { writeFileSync } from 'node:fs';

// Save Helga through the normal widget settings, rather than shuffling for a frame.
export async function showHelga(page) {
    const selector = '[data-widget-type="familypedia-history"]';
    const widget = page.locator(selector);
    const title = widget.locator('.widget-main strong');
    await title.waitFor();
    const person = widget.locator('[data-setting="person"]');
    if (!await person.count()) throw Error('Family history Person setting requires Familypedia PR #86');
    const options = await person.locator('option').evaluateAll((options) =>
        options.map((option) => ({ value: option.value, label: option.textContent.trim() })),
    );
    const helga = options.find(({ label }) => label === 'Helga Auer' || label.startsWith('Helga Auer ('));
    if (!helga) throw Error('Helga is missing from the family widget Person setting');
    if (await person.inputValue() !== helga.value) {
        await page.locator('.edit-btn').click();
        await widget.locator('.widget-cog').click();
        await person.selectOption(helga.value);
        await page.waitForFunction((selector) => !document.querySelector(selector).hasAttribute('aria-busy'), selector);
        await page.keyboard.press('Escape');
        await page.reload();
    }
    await title.waitFor();
    if ((await title.innerText()).trim() !== 'Helga Auer' || await person.inputValue() !== helga.value) {
        throw Error('Helga did not persist as the family widget’s starting person');
    }
    await widget.locator('img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
}

// Render the final view at twice its CSS resolution for high-density displays.
export async function screenshotFinalView(page) {
    await showHelga(page);
    const viewport = page.viewportSize();
    const session = await page.context().newCDPSession(page);
    try {
        await session.send('Emulation.setDeviceMetricsOverride', {
            ...viewport,
            deviceScaleFactor: 2,
            mobile: false,
        });
        await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        const { data } = await session.send('Page.captureScreenshot', {
            format: 'png',
            fromSurface: true,
            captureBeyondViewport: false,
        });
        const png = Buffer.from(data, 'base64');
        if (png.readUInt32BE(16) !== viewport.width * 2 ||
            png.readUInt32BE(20) !== viewport.height * 2) {
            throw Error('Final screenshot did not render at double pixel density');
        }
        writeFileSync('dist/anna.png', png);
    } finally {
        await session.send('Emulation.clearDeviceMetricsOverride');
        await session.detach();
    }
}
