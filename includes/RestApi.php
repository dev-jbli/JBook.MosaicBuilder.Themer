<?php

declare(strict_types=1);

namespace JBook\MosaicBuilder\Themer;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

/**
 * REST API controller for persisting Color Variable Generator settings and optional frontend CSS.
 */
final class RestApi
{
    public const NAMESPACE          = 'jbook-mosaicbuilder-themer/v1';
    public const OPTION_CONFIG      = 'jbook_mosaicbuilder_themer_color_config';
    public const OPTION_CSS         = 'jbook_mosaicbuilder_themer_color_css';
    public const OPTION_ENQUEUE_CSS = 'jbook_mosaicbuilder_themer_enqueue_frontend_css';

    public function register(): void
    {
        add_action('rest_api_init', [$this, 'registerRoutes']);
    }

    public function registerRoutes(): void
    {
        register_rest_route(
            self::NAMESPACE,
            '/color-config',
            [
                [
                    'methods'             => WP_REST_Server::READABLE,
                    'callback'            => [$this, 'handleGetConfig'],
                    'permission_callback' => [$this, 'checkPermission'],
                ],
                [
                    'methods'             => WP_REST_Server::CREATABLE,
                    'callback'            => [$this, 'handleSaveConfig'],
                    'permission_callback' => [$this, 'checkPermission'],
                ],
            ]
        );
    }

    /**
     * @return bool|WP_Error
     */
    public function checkPermission()
    {
        if (current_user_can('edit_theme_options') || current_user_can('manage_options')) {
            return true;
        }

        return new WP_Error(
            'jbook_mosaicbuilder_themer_forbidden',
            __('You do not have permission to configure MosaicBuilder Themer color variables.', 'jbook-mosaicbuilder-themer'),
            ['status' => 403]
        );
    }

    /**
     * @return array{config: mixed, generatedCss: string, enqueueFrontendCss: bool}
     */
    public function getStoredPayload(): array
    {
        $config     = get_option(self::OPTION_CONFIG, null);
        $css        = get_option(self::OPTION_CSS, '');
        $enqueueCss = (bool) get_option(self::OPTION_ENQUEUE_CSS, false);

        return [
            'config'             => is_array($config) ? $config : null,
            'generatedCss'       => is_string($css) ? $css : '',
            'enqueueFrontendCss' => $enqueueCss,
        ];
    }

    public function handleGetConfig(WP_REST_Request $request): WP_REST_Response
    {
        return new WP_REST_Response($this->getStoredPayload(), 200);
    }

    public function handleSaveConfig(WP_REST_Request $request): WP_REST_Response
    {
        $params = $request->get_json_params();
        if (!is_array($params)) {
            return new WP_REST_Response(
                ['message' => __('Invalid JSON payload.', 'jbook-mosaicbuilder-themer')],
                400
            );
        }

        if (isset($params['config']) && is_array($params['config'])) {
            $sanitizedConfig = $this->sanitizeRecursive($params['config']);
            update_option(self::OPTION_CONFIG, $sanitizedConfig, false);
        }

        if (isset($params['generatedCss']) && is_string($params['generatedCss'])) {
            $sanitizedCss = $this->sanitizeCss($params['generatedCss']);
            update_option(self::OPTION_CSS, $sanitizedCss, false);
        }

        if (array_key_exists('enqueueFrontendCss', $params)) {
            $enqueue = (bool) $params['enqueueFrontendCss'];
            update_option(self::OPTION_ENQUEUE_CSS, $enqueue ? 1 : 0, true);
        }

        return new WP_REST_Response(
            [
                'saved' => true,
                'data'  => $this->getStoredPayload(),
            ],
            200
        );
    }

    /**
     * Recursively sanitize arbitrary JSON config arrays while preserving booleans, numbers, and strings.
     *
     * @param mixed $value
     * @return mixed
     */
    private function sanitizeRecursive($value)
    {
        if (is_array($value)) {
            $clean = [];
            foreach ($value as $k => $v) {
                $cleanKey         = is_int($k) ? $k : sanitize_text_field((string) $k);
                $clean[$cleanKey] = $this->sanitizeRecursive($v);
            }
            return $clean;
        }

        if (is_bool($value) || is_int($value) || is_float($value) || $value === null) {
            return $value;
        }

        return sanitize_text_field((string) $value);
    }

    private function sanitizeCss(string $css): string
    {
        // Strip HTML tags and any closing style tag sequences to keep inline stylesheet output safe.
        $clean = wp_strip_all_tags($css);
        $clean = str_ireplace(['</style', '<script', 'expression(', 'javascript:'], '', $clean);
        return trim($clean);
    }
}
