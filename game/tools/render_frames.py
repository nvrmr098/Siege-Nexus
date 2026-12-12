# Renders intro frames with headless Chromium. Usage: python3 render_frames.py W H fps out_dir [t1,t2,...]
import asyncio, sys, time, os
from playwright.async_api import async_playwright
W, H, FPS, OUT = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
times = [float(x) for x in sys.argv[5].split(',')] if len(sys.argv) > 5 else None
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file:///tmp/trailer/index.html')
        for _ in range(240):
            if await pg.evaluate('!!window.__ready || !!window.__err'): break
            await pg.wait_for_timeout(500)
        err = await pg.evaluate('window.__err || null')
        if err: print('INIT ERROR', err, errs[:3]); return
        dur = await pg.evaluate('window.__DUR')
        ts = times if times else [i / FPS for i in range(int(round(dur * FPS)))]
        t0 = time.time()
        for i, t in enumerate(ts):
            if times:  # warm up to the time for stills
                k = 0.0
                while k < t: await pg.evaluate(f'window.__frame({k})'); k += 1 / FPS
            await pg.evaluate(f'window.__frame({t})')
            await pg.screenshot(path=f'{OUT}/f{i:04d}.jpg' if not times else f'{OUT}/t{t:.2f}.jpg', type='jpeg', quality=94)
            if i % 24 == 0: print(f'frame {i}/{len(ts)} t={t:.2f} {time.time()-t0:.0f}s', flush=True)
        print('done', len(ts), 'frames', round(time.time() - t0), 's; errors:', errs[:5])
        await b.close()
asyncio.run(main())
