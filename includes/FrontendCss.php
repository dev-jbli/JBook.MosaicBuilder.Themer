<?php

declare(strict_types=1);

namespace JBook\MosaicBuilder\Themer;

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Optionally enqueues generated dark-mode and utility class CSS on the frontend and Mosaic preview
 * when explicitly enabled by the user (opt-in, disabled by default).
 */
final class FrontendCss
{
    public const STYLE_HANDLE = 'jbook-mosaicbuilder-themer-colors';

    private RestApi $restApi;

    public function __construct(RestApi $restApi)
    {
        $this->restApi = $restApi;
    }

    public function register(): void
    {
        add_action('wp_enqueue_scripts', [$this, 'enqueueFrontendStyles'], 999);
    }

    public function enqueueFrontendStyles(): void
    {
        $payload = $this->restApi->getStoredPayload();

        if (!$payload['enqueueFrontendCss']) {
            return;
        }

        $css = trim($payload['generatedCss']);
        if ($css === '') {
            return;
        }

        wp_register_style(self::STYLE_HANDLE, false, [], JBOOK_MOSAICBUILDER_THEMER_VERSION);
        wp_enqueue_style(self::STYLE_HANDLE);
        wp_add_inline_style(self::STYLE_HANDLE, $css);
    }
}
