import js from '@eslint/js';
import globals from 'globals';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

const srcDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src');
const featuresDir = path.join(srcDir, 'features');

const relativeInside = (dir, file) => {
  const relative = path.relative(dir, file);
  return relative === '' || relative.startsWith('..') || path.isAbsolute(relative)
    ? null
    : relative;
};

/** Layer of a file inside src/ (app, pages, features or shared), or null outside them. */
const layerOf = (file) => {
  const layer = relativeInside(srcDir, file)?.split(path.sep)[0];
  return ['app', 'pages', 'features', 'shared'].includes(layer) ? layer : null;
};

const featureOf = (file) => relativeInside(featuresDir, file)?.split(path.sep)[0] ?? null;

const pageOf = (file) =>
  relativeInside(path.join(srcDir, 'pages'), file)?.replace(/\.tsx?$/, '') ?? null;

const isFeatureEntry = (feature, target) =>
  ['', 'index', 'index.ts'].includes(path.relative(path.join(featuresDir, feature), target));

// Layers import only the layers to their right: app → pages → features → shared.
const layerBoundaries = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      featureToFeature:
        'Feature "{{from}}" must not import feature "{{to}}"; move what both need to shared/.',
      deepImport: 'Import feature "{{feature}}" only through its index.ts.',
      upwardImport: '{{from}}/ must not import from {{to}}/.',
      pageToPage:
        'Page "{{from}}" must not import page "{{to}}"; move what both need to a feature or shared/.',
    },
  },
  create(context) {
    const fromLayer = layerOf(context.filename);
    const fromFeature = featureOf(context.filename);
    const fromPage = pageOf(context.filename);
    const forbiddenTargets = {
      shared: ['features', 'pages', 'app'],
      features: ['pages', 'app'],
      pages: ['app'],
    };

    const check = (node) => {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string' || !specifier.startsWith('.')) return;
      const target = path.resolve(path.dirname(context.filename), specifier);
      const toLayer = layerOf(target);

      if (fromLayer && forbiddenTargets[fromLayer]?.includes(toLayer)) {
        context.report({ node, messageId: 'upwardImport', data: { from: fromLayer, to: toLayer } });
        return;
      }
      if (fromLayer === 'pages' && toLayer === 'pages' && pageOf(target) !== fromPage) {
        context.report({
          node,
          messageId: 'pageToPage',
          data: { from: fromPage, to: pageOf(target) },
        });
        return;
      }

      const toFeature = featureOf(target);
      if (!toFeature || toFeature === fromFeature) return;
      if (fromFeature) {
        context.report({
          node,
          messageId: 'featureToFeature',
          data: { from: fromFeature, to: toFeature },
        });
      } else if (!isFeatureEntry(toFeature, target)) {
        context.report({ node, messageId: 'deepImport', data: { feature: toFeature } });
      }
    };

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

const HEX_COLOUR = '/#[0-9a-fA-F]{3,8}\\b/';
const hexMessage = 'No hex colour literals; use the CSS variables in app/styles/.';

export default defineConfig([
  globalIgnores(['dist', 'build']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      tvujdoklad: { rules: { 'layer-boundaries': layerBoundaries } },
    },
    rules: {
      'tvujdoklad/layer-boundaries': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      // Invoice design palettes: PDFs and their previews cannot read CSS variables.
      'src/shared/lib/invoiceDesigns.ts',
      // pdfmake document definition: PDF colours are plain values, not CSS.
      'src/features/invoices/pdf/*.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: `Literal[value=${HEX_COLOUR}]`, message: hexMessage },
        { selector: `TemplateElement[value.raw=${HEX_COLOUR}]`, message: hexMessage },
      ],
    },
  },
]);
