import { isDarkModeStrategy, type ColorGeneratorConfig } from '../types';
import { createDefaultConfig } from '../defaults';
import { sanitizeDeletedColorRecords } from '../core';

const LOCAL_STORAGE_KEY = 'jbook_mosaicbuilder_themer_color_config_v1';

interface LocalizedPluginConfig {
  version?: string;
  restUrl?: string;
  nonce?: string;
  canEditTheme?: boolean;
  modules?: Array<{ id: string; title: string; enabled: boolean }>;
  savedState?: {
    config: Partial<ColorGeneratorConfig> | null;
    generatedCss?: string;
    enqueueFrontendCss?: boolean;
  };
}

declare global {
  interface Window {
    jbookMosaicBuilderThemerConfig?: LocalizedPluginConfig;
  }
}

function mergeWithDefaults(raw: Partial<ColorGeneratorConfig> | null | undefined): ColorGeneratorConfig {
  const defaults = createDefaultConfig();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  return {
    variablePrefix: typeof raw.variablePrefix === 'string' ? raw.variablePrefix : defaults.variablePrefix,
    classPrefix: typeof raw.classPrefix === 'string' ? raw.classPrefix : defaults.classPrefix,
    darkModeStrategy: isDarkModeStrategy(raw.darkModeStrategy)
      ? raw.darkModeStrategy
      : defaults.darkModeStrategy,
    syncDarkModeToMosaic:
      typeof raw.syncDarkModeToMosaic === 'boolean'
        ? raw.syncDarkModeToMosaic
        : defaults.syncDarkModeToMosaic,
    conflictStrategy:
      raw.conflictStrategy === 'update' || raw.conflictStrategy === 'skip'
        ? raw.conflictStrategy
        : defaults.conflictStrategy,
    enqueueFrontendCss:
      typeof raw.enqueueFrontendCss === 'boolean'
        ? raw.enqueueFrontendCss
        : defaults.enqueueFrontendCss,
    groups: Array.isArray(raw.groups) && raw.groups.length > 0 ? raw.groups : defaults.groups,
    deletedColors: sanitizeDeletedColorRecords(raw.deletedColors),
  };
}

/**
 * Loads the initial Color Generator config from WordPress localized state, falling back to localStorage or starter defaults.
 */
export function loadInitialColorConfig(): ColorGeneratorConfig {
  if (typeof window !== 'undefined') {
    const wpSaved = window.jbookMosaicBuilderThemerConfig?.savedState;
    if (wpSaved?.config) {
      return mergeWithDefaults({
        ...wpSaved.config,
        enqueueFrontendCss:
          typeof wpSaved.enqueueFrontendCss === 'boolean'
            ? wpSaved.enqueueFrontendCss
            : wpSaved.config.enqueueFrontendCss,
      });
    }

    try {
      const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        return mergeWithDefaults(JSON.parse(stored) as Partial<ColorGeneratorConfig>);
      }
    } catch {
      // Ignore storage errors
    }
  }

  return createDefaultConfig();
}

/**
 * Persists the Color Generator config and generated CSS snapshot to WordPress REST API (and localStorage mirror).
 */
export async function persistColorConfig(
  config: ColorGeneratorConfig,
  generatedCss: string
): Promise<{ ok: boolean; error?: string }> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Non-fatal
    }

    const wpConfig = window.jbookMosaicBuilderThemerConfig;
    if (wpConfig?.restUrl && wpConfig?.nonce) {
      try {
        const res = await fetch(wpConfig.restUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-WP-Nonce': wpConfig.nonce,
          },
          body: JSON.stringify({
            config,
            generatedCss,
            enqueueFrontendCss: config.enqueueFrontendCss,
          }),
        });

        if (!res.ok) {
          return { ok: false, error: `HTTP ${res.status}` };
        }

        // Keep in-memory localized state synchronized for re-opens without full page reload
        wpConfig.savedState = {
          config,
          generatedCss,
          enqueueFrontendCss: config.enqueueFrontendCss,
        };
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  }

  return { ok: true };
}
