import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';

const fps = 30;

// Chromium emits frames on changes, sometimes faster than the target frame
// rate. Round absolute timestamps so rounding errors never accumulate.
export async function capture(page) {
    const session = await page.context().newCDPSession(page);
    const base = 'cache/record/take-' + Date.now();
    const encoder = spawn(
        'ffmpeg',
        [
            '-v',
            'error',
            '-f',
            'image2pipe',
            '-framerate',
            String(fps),
            '-c:v',
            'mjpeg',
            '-i',
            'pipe:0',
            '-an',
            '-c:v',
            'libx264',
            '-threads',
            '4',
            '-preset',
            'veryfast',
            '-crf',
            '17',
            '-pix_fmt',
            'yuv420p',
            base + '.mp4',
        ],
        { stdio: ['pipe', 'ignore', 'inherit'] },
    );
    const closed = once(encoder, 'close');
    const chapters = [];
    let start,
        previous,
        frames = 0;
    function frameAt(ms) {
        return Math.round(((ms - start) * fps) / 1000);
    }
    function holdUntil(ms) {
        const target = frameAt(ms);
        while (frames < target) {
            encoder.stdin.write(previous);
            frames++;
        }
    }
    session.on('Page.screencastFrame', ({ sessionId, data, metadata }) => {
        session.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
        const ms = (metadata.timestamp ?? Date.now() / 1000) * 1000;
        if (previous) holdUntil(ms);
        else start = ms;
        previous = Buffer.from(data, 'base64');
    });
    await session.send('Page.startScreencast', { format: 'jpeg', quality: 93, everyNthFrame: 1 });
    return {
        chapter(title) {
            const frame = chapters.length ? frameAt(Date.now()) : 0;
            chapters.push({ frame, title });
            writeFileSync(base + '.json', JSON.stringify(chapters, null, 2));
        },
        async stop() {
            await session.send('Page.stopScreencast');
            if (previous) holdUntil(Date.now());
            encoder.stdin.end();
            const [status] = await closed;
            if (status !== 0 || !frames) throw Error('Video capture failed');
        },
        exportVideo() {
            exportVideos(base, chapters, frames);
        },
    };
}

export function exportVideos(base, chapters, frames) {
    mkdirSync('dist', { recursive: true });
    // Retiming must apply to the chapter clock as well as the video stream.
    for (const [file, scale] of [
        ['anna.mp4', 1],
        ['anna-slower.mp4', 4 / 3],
    ]) {
        const ms = (frame) => Math.round((frame * 1000 * scale) / fps);
        const metadata = [';FFMETADATA1'];
        for (const [i, { frame, title }] of chapters.entries()) {
            const end = chapters[i + 1]?.frame ?? frames;
            if (!(frame < end)) throw Error('Invalid chapter time for ' + title);
            const escaped = title.replace(/[\\=;#\n]/g, (ch) => '\\' + ch);
            metadata.push(
                '[CHAPTER]',
                'TIMEBASE=1/1000',
                'START=' + ms(frame),
                'END=' + ms(end),
                'title=' + escaped,
            );
        }
        const output = base + '-chapters.mp4';
        execFileSync(
            'ffmpeg',
            [
                '-y',
                '-v',
                'error',
                '-itsscale',
                String(scale),
                '-i',
                base + '.mp4',
                '-f',
                'ffmetadata',
                '-i',
                'pipe:0',
                '-map',
                '0:v',
                '-map_chapters',
                '1',
                '-c',
                'copy',
                '-movflags',
                '+faststart',
                output,
            ],
            { input: metadata.join('\n') + '\n' },
        );
        const result = JSON.parse(
            execFileSync('ffprobe', ['-v', 'error', '-show_chapters', '-of', 'json', output]),
        );
        if (
            result.chapters.length !== chapters.length ||
            chapters.some(
                ({ frame, title }, i) =>
                    result.chapters[i].tags.title !== title ||
                    Math.abs(result.chapters[i].start_time * 1000 - ms(frame)) > 1,
            )
        )
            throw Error('MP4 chapter verification failed');
        renameSync(output, 'dist/' + file);
        console.log('Verified', chapters.length, 'chapters in dist/' + file);
    }
}
