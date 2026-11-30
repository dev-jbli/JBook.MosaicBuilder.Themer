<?php

declare(strict_types=1);

namespace JBook\MosaicBuilder\Themer;

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Main plugin container and extensible feature registry for JBook.MosaicBuilder.Themer.
 */
final class Plugin
{
    private static ?self $instance = null;

    /** @var array<string, array{id: string, title: string, enabled: bool}> */
    private array $modules = [];

    private EditorAssets $editorAssets;
    private RestApi $restApi;
    private FrontendCss $frontendCss;
    private SettingsPage $settingsPage;

    private function __construct()
    {
        $this->restApi      = new RestApi();
        $this->editorAssets = new EditorAssets($this->restApi);
        $this->frontendCss  = new FrontendCss($this->restApi);
        $this->settingsPage = new SettingsPage(fn (): bool => $this->isMosaicActive());

        $this->registerModule('color-generator', 'Color Variable Generator', true);
        $this->registerModule('breakpoint-icons', 'Breakpoint Icons', true);
    }

    public static function instance(): self
    {
        if (self::$instance === null) {
            self::$instance = new self();
        }

        return self::$instance;
    }

    public function registerModule(string $id, string $title, bool $enabled = true): void
    {
        $this->modules[$id] = [
            'id'      => $id,
            'title'   => $title,
            'enabled' => $enabled,
        ];
    }

    /**
     * @return array<string, array{id: string, title: string, enabled: bool}>
     */
    public function getModules(): array
    {
        $modules = $this->modules;

        if (isset($modules['color-generator'])) {
            $modules['color-generator']['enabled'] = $this->isThemerEnabled();
        }

        if (isset($modules['breakpoint-icons'])) {
            $modules['breakpoint-icons']['enabled'] = $this->isBreakpointIconsEnabled();
        }

        /**
         * Filters registered JBook.MosaicBuilder.Themer editor enhancement modules.
         *
         * @param array<string, array{id: string, title: string, enabled: bool}> $modules
         */
        return apply_filters('jbook_mosaicbuilder_themer_modules', $modules);
    }

    public function isThemerEnabled(): bool
    {
        /**
         * Filters whether the JBook.MosaicBuilder.Themer Color Variable Generator feature is enabled.
         *
         * @param bool $enabled Whether the themer feature is enabled.
         */
        return (bool) apply_filters('jbook_mosaicbuilder_themer_enabled', $this->settingsPage->isThemerEnabled());
    }

    public function isBreakpointIconsEnabled(): bool
    {
        /**
         * Filters whether the JBook.MosaicBuilder.Themer Breakpoint Icons feature is enabled.
         *
         * @param bool $enabled Whether the breakpoint icons feature is enabled.
         */
        return (bool) apply_filters(
            'jbook_mosaicbuilder_themer_breakpoint_icons_enabled',
            $this->settingsPage->isBreakpointIconsEnabled()
        );
    }

    public function isMosaicActive(): bool
    {
        return defined('MOSAIC_FILE') || function_exists('mosaicBootstrapV1');
    }

    public function boot(): void
    {
        $this->settingsPage->register();

        $themerEnabled     = $this->isThemerEnabled();
        $modules           = $this->getModules();
        $hasEnabledModules = false;

        foreach ($modules as $module) {
            if (!empty($module['enabled'])) {
                $hasEnabledModules = true;
                break;
            }
        }

        if (!$themerEnabled && !$hasEnabledModules) {
            return;
        }

        if (!$this->isMosaicActive()) {
            add_action('admin_notices', [$this, 'renderMissingMosaicNotice']);
            return;
        }

        if ($themerEnabled) {
            $this->restApi->register();
            $this->frontendCss->register();
        }

        if ($hasEnabledModules) {
            $this->editorAssets->register($modules);
        }
    }

    public function renderMissingMosaicNotice(): void
    {
        if (!current_user_can('activate_plugins')) {
            return;
        }

        printf(
            '<div class="notice notice-warning"><p><strong>%s</strong>: %s</p></div>',
            esc_html__('JBook.MosaicBuilder.Themer', 'jbook-mosaicbuilder-themer'),
            esc_html__('MosaicBuilder (Mosaic Pro) must be installed and active for editor enhancements to load.', 'jbook-mosaicbuilder-themer')
        );
    }
}
