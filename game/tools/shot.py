# Headless screenshot harness. Usage: python3 shot.py <script.json-ish steps via argv>
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STEPS = json.loads(sys.argv[1]); W = int(sys.argv[2]) if len(sys.argv) > 2 else 412; H = int(sys.argv[3]) if len(sys.argv) > 3 else 915
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=float(sys.argv[4]) if len(sys.argv) > 4 else 1, has_touch=False)
        errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ' ' + m.text) if m.type in ('error', 'warning') else None)
        await pg.goto('file:///home/claude/siege-nexus/app/src/main/assets/index.html')
        t0 = time.time()
        for s in STEPS:
            k = s[0]
            if k == 'wait': await pg.wait_for_timeout(int(s[1] * 1000))
            elif k == 'js': r = await pg.evaluate(s[1]); print('js ->', str(r)[:300])
            elif k == 'click': await pg.mouse.click(s[1], s[2])
            elif k == 'sel': await pg.evaluate('s => document.querySelector(s).click()', s[1])
            elif k == 'shot': await pg.screenshot(path='/tmp/shots/' + s[1] + '.jpg', type='jpeg', quality=88); print('shot', s[1], round(time.time() - t0, 1))
            elif k == 'drag':
                await pg.mouse.move(s[1], s[2]); await pg.mouse.down(); 
                for i in range(1, 11): await pg.mouse.move(s[1] + (s[3]-s[1])*i/10, s[2] + (s[4]-s[2])*i/10); await pg.wait_for_timeout(30)
                await pg.mouse.up()
        print('errors:', errs[:12])
        await b.close()
asyncio.run(main())
