/**
 * Extensible feature registry for JBook.MosaicBuilder.Themer.
 * Future MosaicBuilder Editor UI enhancements register here cleanly.
 */
export interface MosaicBuilderThemerFeature {
  id: string;
  title: string;
  mount: () => () => void;
}

class FeatureRegistry {
  private features = new Map<string, MosaicBuilderThemerFeature>();
  private cleanups: Array<() => void> = [];

  register(feature: MosaicBuilderThemerFeature): void {
    this.features.set(feature.id, feature);
  }

  mountAll(): void {
    const enabledFromWp = window.jbookMosaicBuilderThemerConfig?.modules;
    const enabledSet = enabledFromWp
      ? new Set(enabledFromWp.filter((m: { enabled: boolean }) => m.enabled).map((m: { id: string }) => m.id))
      : null;

    for (const feature of this.features.values()) {
      if (enabledSet && !enabledSet.has(feature.id)) {
        continue;
      }
      const cleanup = feature.mount();
      this.cleanups.push(cleanup);
    }
  }

  unmountAll(): void {
    for (const cleanup of this.cleanups) {
      cleanup();
    }
    this.cleanups = [];
  }
}

export const featureRegistry = new FeatureRegistry();
