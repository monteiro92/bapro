import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FLYER_CATEGORY_PALETTES,
  detectProductFlyerPalette,
  resolveActiveFlyerPalette,
} from './divulgacaoPalettes.ts';

test('defines all 8 requested category palettes', () => {
  assert.deepEqual(
    FLYER_CATEGORY_PALETTES.map((p) => p.id),
    ['acai', 'pizza', 'hamburguer', 'sucos', 'japonesa', 'frango', 'sobremesas', 'marmitas']
  );
});

test('auto-detects every food category accurately from category, name, or description', () => {
  assert.equal(detectProductFlyerPalette({ name: 'Barca Tropical Saborô 1L' })?.id, 'acai');
  assert.equal(detectProductFlyerPalette({ name: 'Copo Açaí Saborô 500ml' })?.id, 'acai');
  assert.equal(detectProductFlyerPalette({ name: 'Pizza Calabresa Grande' })?.id, 'pizza');
  assert.equal(detectProductFlyerPalette({ name: 'X-Bacon Smash Duplo' })?.id, 'hamburguer');
  assert.equal(detectProductFlyerPalette({ name: 'Suco Natural de Laranja 500ml' })?.id, 'sucos');
  assert.equal(detectProductFlyerPalette({ name: 'Combinado Sushi 24 peças' })?.id, 'japonesa');
  assert.equal(detectProductFlyerPalette({ name: 'Balde de Frango Frito Crocante' })?.id, 'frango');
  assert.equal(detectProductFlyerPalette({ name: 'Gelato Pistache & Belga 300g' })?.id, 'sobremesas');
  assert.equal(detectProductFlyerPalette({ name: 'Milk-Shake Ovomaltine 400ml' })?.id, 'sobremesas');
  assert.equal(detectProductFlyerPalette({ name: 'Marmitex Executiva Picanha' })?.id, 'marmitas');
  assert.equal(detectProductFlyerPalette({ category: 'Pizzas', name: 'Especial da Casa' })?.id, 'pizza');
  assert.equal(detectProductFlyerPalette({ name: 'Produto Sem Categoria' }), null);
});

test('manual override takes precedence over automatic detection and template mode clears override', () => {
  const autoRes = resolveActiveFlyerPalette('auto', { name: 'Copo Açaí 500ml' });
  assert.equal(autoRes.isAuto, true);
  assert.equal(autoRes.palette?.id, 'acai');

  const manualRes = resolveActiveFlyerPalette('hamburguer', { name: 'Copo Açaí 500ml' });
  assert.equal(manualRes.isAuto, false);
  assert.equal(manualRes.palette?.id, 'hamburguer');
  assert.equal(manualRes.detected?.id, 'acai');

  const tplRes = resolveActiveFlyerPalette('template', { name: 'Copo Açaí 500ml' });
  assert.equal(tplRes.isAuto, false);
  assert.equal(tplRes.palette, null);
});
