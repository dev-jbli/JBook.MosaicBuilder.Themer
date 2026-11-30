<?php

declare(strict_types=1);

namespace JBook\MosaicBuilder\Themer;

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Enqueues JBook.MosaicBuilder.Themer editor UI assets inside the MosaicBuilder Editor screen.
 */
final class EditorAssets
{
    public const SCRIPT_HANDLE = 'jbook-mosaicbuilder-themer-editor';
    public const STYLE_HANDLE  = 'jbook-mosaicbuilder-themer-editor-css';

    private RestApi $restApi;

    /** @var array<string, array{id: string, title: string, enabled: bool}> */
    private array $modules = [];

    public function __construct(RestApi $restApi)
    {
        $this->restApi = $restApi;
    }

    /**
     * @param array<string, array{id: string, title: string, enabled: bool}> $modules
     */
    public function register(array $modules): void
    {
        $this->modules = $modules;

        // MosaicBuilder resets WP scripts/styles in AbstractEditorAction and enqueues its own at priority 1000.
        add_action('mosaic_editor_enqueue_scripts', [$this, 'enqueueEditorAssets'], 1010);
    }

    public function enqueueEditorAssets(): void
    {
        $jsFile  = JBOOK_MOSAICBUILDER_THEMER_DIR . 'build/editor.js';
        $cssFile = JBOOK_MOSAICBUILDER_THEMER_DIR . 'build/editor.css';

        if (!file_exists($jsFile)) {
            return;
        }

        $jsVer  = (string) filemtime($jsFile);
        $cssVer = file_exists($cssFile) ? (string) filemtime($cssFile) : JBOOK_MOSAICBUILDER_THEMER_VERSION;

        if (file_exists($cssFile)) {
            wp_enqueue_style(
                self::STYLE_HANDLE,
                JBOOK_MOSAICBUILDER_THEMER_URL . 'build/editor.css',
                [],
                $cssVer
            );
        }

        wp_enqueue_script(
            self::SCRIPT_HANDLE,
            JBOOK_MOSAICBUILDER_THEMER_URL . 'build/editor.js',
            [],
            $jsVer,
            true
        );

        wp_localize_script(
            self::SCRIPT_HANDLE,
            'jbookMosaicBuilderThemerConfig',
            [
                'version'            => JBOOK_MOSAICBUILDER_THEMER_VERSION,
                'restUrl'            => esc_url_raw(rest_url(RestApi::NAMESPACE . '/color-config')),
                'nonce'              => wp_create_nonce('wp_rest'),
                'modules'            => array_values($this->modules),
                'savedState'         => $this->restApi->getStoredPayload(),
                'canEditTheme'       => current_user_can('edit_theme_options'),
            ]
        );
    }
}
