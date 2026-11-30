import { featureRegistry } from './features/registry';
import { colorGeneratorFeature } from './features/color-generator';
import { breakpointIconsFeature } from './features/breakpoint-icons';

function boot(): void {
  featureRegistry.register(colorGeneratorFeature);
  featureRegistry.register(breakpointIconsFeature);
  featureRegistry.mountAll();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
