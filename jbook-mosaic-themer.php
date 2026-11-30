<?php
/**
 * Plugin Name:       JBook.MosaicThemer
 * Plugin URI:        https://github.com/jbook/mosaic-themer
 * Description:       Enhancement suite for the MosaicBuilder Editor UI, featuring a Core Framework-inspired Color Variable Generator with live Mosaic style variable synchronization.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      8.0
 * Author:            JBook
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       jbook-mosaic-themer
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

define('JBOOK_MOSAIC_THEMER_VERSION', '1.0.0');
define('JBOOK_MOSAIC_THEMER_FILE', __FILE__);
define('JBOOK_MOSAIC_THEMER_DIR', plugin_dir_path(__FILE__));
define('JBOOK_MOSAIC_THEMER_URL', plugin_dir_url(__FILE__));

require_once JBOOK_MOSAIC_THEMER_DIR . 'includes/RestApi.php';
require_once JBOOK_MOSAIC_THEMER_DIR . 'includes/EditorAssets.php';
require_once JBOOK_MOSAIC_THEMER_DIR . 'includes/FrontendCss.php';
require_once JBOOK_MOSAIC_THEMER_DIR . 'includes/SettingsPage.php';
require_once JBOOK_MOSAIC_THEMER_DIR . 'includes/Plugin.php';

add_action('plugins_loaded', static function (): void {
    \JBook\MosaicThemer\Plugin::instance()->boot();
}, 20);
