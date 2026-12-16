import { devices, expect, test } from '@playwright/test';

test.use({ viewport: devices['iPhone 14'].viewport, isMobile: true, hasTouch: true });

test('Sakura stays in frame on a tall mobile card and fills the card on desktop', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('settings', JSON.stringify({ zenBackground: 'sakura' }));
    localStorage.setItem('todos', JSON.stringify([{
      id: 'backdrop-task', todo: 'Sketch the next design concept', completed: false,
      isCluster: false, isPinned: false, parentId: null, createdAt: new Date().toISOString(),
    }]));
  });
  await page.goto('/#zenmode');
  const scene = page.locator('svg.zen-backdrop-scene');
  await expect(scene).toBeVisible();
  const visibleArtwork = () => scene.evaluate((svg: SVGSVGElement) => {
    const canvas = svg.getBoundingClientRect();
    const card = svg.parentElement!.getBoundingClientRect();
    const branch = svg.querySelector('animateTransform')!.parentElement!.getBoundingClientRect();
    return {
      sceneWidth: canvas.width,
      sceneHeight: canvas.height,
      cardWidth: card.width,
      cardHeight: card.height,
      branchVisible: Math.min(canvas.right, branch.right) - Math.max(canvas.left, branch.left),
    };
  });
  const mobile = await visibleArtwork();
  expect(mobile.sceneWidth).toBeCloseTo(mobile.cardWidth);
  expect(mobile.sceneHeight).toBeLessThan(mobile.cardHeight / 2);
  expect(mobile.branchVisible).toBeGreaterThan(60);

  await page.setViewportSize({ width: 1440, height: 1000 });
  const desktop = await visibleArtwork();
  expect(desktop.sceneWidth).toBeCloseTo(desktop.cardWidth);
  expect(desktop.sceneHeight).toBeCloseTo(desktop.cardHeight);
});

test('SVG motion resumes on foregrounding with the legacy media-query API', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    localStorage.setItem('settings', JSON.stringify({ zenBackground: 'koi' }));
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = query => {
      const result = matchMedia(query);
      if (query === '(prefers-reduced-motion: reduce)') {
        Object.defineProperties(result, {
          addEventListener: { value: undefined },
          removeEventListener: { value: undefined },
        });
      }
      return result;
    };
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  });
  await page.goto('/#zenmode');
  const scene = page.locator('svg.zen-backdrop-scene');
  await expect(scene).toBeVisible();
  expect(await scene.evaluate((svg: SVGSVGElement) => svg.animationsPaused())).toBe(true);

  const fish = scene.locator('animateMotion').first();
  const position = () => fish.evaluate(motion => {
    const matrix = (motion.parentElement as unknown as SVGGraphicsElement).getCTM();
    return matrix && [matrix.e, matrix.f];
  });
  const held = await position();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => scene.evaluate((svg: SVGSVGElement) => svg.animationsPaused())).toBe(false);
  await expect.poll(position).not.toEqual(held);
});
