<?php

declare(strict_types=1);

namespace JBook\MosaicBuilder\Themer;

use Closure;

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Registers the JBook settings screen (accessible via the plugin's Settings link, hidden from the admin menu)
 * for enabling or disabling JBook MosaicBuilder features.
 */
final class SettingsPage
{
    public const PAGE_SLUG                      = 'jbook';
    public const OPTION_GROUP                   = 'jbook_settings';
    public const OPTION_THEMER_ENABLED          = 'jbook_mosaicbuilder_themer_enabled';
    public const OPTION_BREAKPOINT_ICONS_ENABLED = 'jbook_mosaicbuilder_themer_breakpoint_icons_enabled';
    public const SECTION_FEATURES               = 'jbook_features_section';

    private ?string $hookSuffix = null;
    private ?Closure $mosaicActiveChecker;

    public function __construct(?Closure $mosaicActiveChecker = null)
    {
        $this->mosaicActiveChecker = $mosaicActiveChecker;
    }

    public function register(): void
    {
        add_action('admin_menu', [$this, 'addMenuPage']);
        add_action('admin_init', [$this, 'registerSettings']);
        add_action('admin_enqueue_scripts', [$this, 'enqueueAdminStyles']);
        add_filter('plugin_action_links_' . plugin_basename(JBOOK_MOSAICBUILDER_THEMER_FILE), [$this, 'addPluginActionLinks']);
    }

    public function isThemerEnabled(): bool
    {
        $value = get_option(self::OPTION_THEMER_ENABLED, '1');

        return filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }

    public function isBreakpointIconsEnabled(): bool
    {
        $value = get_option(self::OPTION_BREAKPOINT_ICONS_ENABLED, '1');

        return filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }

    /**
     * @param mixed $value
     */
    public function sanitizeEnabledOption($value): string
    {
        return filter_var($value, FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
    }

    public function addMenuPage(): void
    {
        // Register under 'options.php' so the page is routed and titled properly without appearing in the Settings menu.
        $hookSuffix = add_submenu_page(
            'options.php',
            __('JBook', 'jbook-mosaicbuilder-themer'),
            __('JBook', 'jbook-mosaicbuilder-themer'),
            'manage_options',
            self::PAGE_SLUG,
            [$this, 'renderPage']
        );

        if (is_string($hookSuffix)) {
            $this->hookSuffix = $hookSuffix;
        }
    }

    public function registerSettings(): void
    {
        register_setting(
            self::OPTION_GROUP,
            self::OPTION_THEMER_ENABLED,
            [
                'type'              => 'string',
                'sanitize_callback' => [$this, 'sanitizeEnabledOption'],
                'default'           => '1',
            ]
        );

        register_setting(
            self::OPTION_GROUP,
            self::OPTION_BREAKPOINT_ICONS_ENABLED,
            [
                'type'              => 'string',
                'sanitize_callback' => [$this, 'sanitizeEnabledOption'],
                'default'           => '1',
            ]
        );

        add_settings_section(
            self::SECTION_FEATURES,
            __('Features', 'jbook-mosaicbuilder-themer'),
            [$this, 'renderFeaturesSectionDescription'],
            self::PAGE_SLUG
        );

        add_settings_field(
            self::OPTION_THEMER_ENABLED,
            __('Themer', 'jbook-mosaicbuilder-themer'),
            [$this, 'renderThemerField'],
            self::PAGE_SLUG,
            self::SECTION_FEATURES,
            [
                'label_for' => self::OPTION_THEMER_ENABLED,
            ]
        );

        add_settings_field(
            self::OPTION_BREAKPOINT_ICONS_ENABLED,
            __('Breakpoint Icons', 'jbook-mosaicbuilder-themer'),
            [$this, 'renderBreakpointIconsField'],
            self::PAGE_SLUG,
            self::SECTION_FEATURES,
            [
                'label_for' => self::OPTION_BREAKPOINT_ICONS_ENABLED,
            ]
        );
    }

    /**
     * @param array<int, string> $links
     * @return array<int, string>
     */
    public function addPluginActionLinks(array $links): array
    {
        $settingsUrl  = admin_url('admin.php?page=' . self::PAGE_SLUG);
        $settingsLink = sprintf(
            '<a href="%s">%s</a>',
            esc_url($settingsUrl),
            esc_html__('Settings', 'jbook-mosaicbuilder-themer')
        );

        array_unshift($links, $settingsLink);

        return $links;
    }

    public function enqueueAdminStyles(string $hookSuffix): void
    {
        if ($this->hookSuffix === null || $hookSuffix !== $this->hookSuffix) {
            return;
        }

        $css = <<<'CSS'
.jbook-settings-card {
    background: #ffffff;
    border: 1px solid #c3c4c7;
    border-radius: 4px;
    box-shadow: 0 1px 1px rgba(0, 0, 0, 0.04);
    margin-top: 16px;
    max-width: 780px;
    padding: 20px 24px 8px;
}

.jbook-settings-card h2 {
    margin-top: 0;
}

.jbook-toggle-row {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
}

.jbook-switch {
    align-items: center;
    cursor: pointer;
    display: inline-flex;
    gap: 10px;
    position: relative;
}

.jbook-switch input[type="checkbox"] {
    border: 0;
    height: 22px;
    left: 0;
    margin: 0;
    min-width: 0;
    opacity: 0;
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 40px;
}

.jbook-switch-track {
    background: #8c8f94;
    border-radius: 999px;
    display: inline-block;
    flex-shrink: 0;
    height: 22px;
    position: relative;
    transition: background-color 0.15s ease;
    width: 40px;
}

.jbook-switch-track::after {
    background: #ffffff;
    border-radius: 50%;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
    content: "";
    height: 16px;
    left: 3px;
    position: absolute;
    top: 3px;
    transition: transform 0.15s ease;
    width: 16px;
}

.jbook-switch input[type="checkbox"]:checked + .jbook-switch-track {
    background: #2271b1;
}

.jbook-switch input[type="checkbox"]:checked + .jbook-switch-track::after {
    transform: translateX(18px);
}

.jbook-switch input[type="checkbox"]:focus-visible + .jbook-switch-track {
    box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #2271b1;
}

.jbook-switch-label {
    font-weight: 500;
}

.jbook-status-badge {
    border-radius: 999px;
    display: inline-block;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.4;
    padding: 2px 10px;
}

.jbook-status-badge.is-enabled {
    background: #edfaef;
    color: #005c12;
}

.jbook-status-badge.is-disabled {
    background: #f0f0f1;
    color: #50575e;
}

.jbook-mosaic-inactive-note {
    color: #996800;
    margin-top: 8px;
}
CSS;

        wp_add_inline_style('common', $css);
    }

    public function renderPage(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }
        ?>
        <div class="wrap jbook-settings-wrap">
            <h1><?php echo esc_html(get_admin_page_title()); ?></h1>
            <?php settings_errors(); ?>
            <div class="jbook-settings-card">
                <form action="<?php echo esc_url(admin_url('options.php')); ?>" method="post">
                    <?php
                    settings_fields(self::OPTION_GROUP);
                    do_settings_sections(self::PAGE_SLUG);
                    submit_button(__('Save Changes', 'jbook-mosaicbuilder-themer'));
                    ?>
                </form>
            </div>
        </div>
        <?php
    }

    public function renderFeaturesSectionDescription(): void
    {
        $isMosaicActive = $this->mosaicActiveChecker !== null ? ($this->mosaicActiveChecker)() : true;

        printf(
            '<p>%s</p>',
            esc_html__('Enable or disable JBook features for your WordPress site.', 'jbook-mosaicbuilder-themer')
        );

        if (!$isMosaicActive) {
            printf(
                '<p class="description jbook-mosaic-inactive-note">%s</p>',
                esc_html__('Note: MosaicBuilder (Mosaic Pro) is not currently active. Activate MosaicBuilder for editor enhancements to load.', 'jbook-mosaicbuilder-themer')
            );
        }
    }

    public function renderThemerField(): void
    {
        $this->renderFeatureToggleField(
            self::OPTION_THEMER_ENABLED,
            $this->isThemerEnabled(),
            __('Enable the MosaicBuilder Themer feature', 'jbook-mosaicbuilder-themer'),
            __('Loads the Color Variable Generator inside the MosaicBuilder Editor, REST configuration endpoint, and optional frontend CSS. Disabling turns off the Themer feature without deleting your saved color settings.', 'jbook-mosaicbuilder-themer')
        );
    }

    public function renderBreakpointIconsField(): void
    {
        $this->renderFeatureToggleField(
            self::OPTION_BREAKPOINT_ICONS_ENABLED,
            $this->isBreakpointIconsEnabled(),
            __('Enable quick-switch Breakpoint Icons', 'jbook-mosaicbuilder-themer'),
            __('Shows individual breakpoint icon buttons to the left of the default Breakpoints button in the MosaicBuilder Editor top bar for one-click breakpoint switching.', 'jbook-mosaicbuilder-themer')
        );
    }

    private function renderFeatureToggleField(
        string $optionName,
        bool $enabled,
        string $label,
        string $description
    ): void {
        ?>
        <input type="hidden" name="<?php echo esc_attr($optionName); ?>" value="0" />
        <div class="jbook-toggle-row">
            <label class="jbook-switch" for="<?php echo esc_attr($optionName); ?>">
                <input
                    type="checkbox"
                    id="<?php echo esc_attr($optionName); ?>"
                    name="<?php echo esc_attr($optionName); ?>"
                    value="1"
                    <?php checked($enabled); ?>
                />
                <span class="jbook-switch-track" aria-hidden="true"></span>
                <span class="jbook-switch-label"><?php echo esc_html($label); ?></span>
            </label>
            <span class="jbook-status-badge <?php echo $enabled ? 'is-enabled' : 'is-disabled'; ?>">
                <?php echo esc_html($enabled ? __('Enabled', 'jbook-mosaicbuilder-themer') : __('Disabled', 'jbook-mosaicbuilder-themer')); ?>
            </span>
        </div>
        <p class="description">
            <?php echo esc_html($description); ?>
        </p>
        <?php
    }
}
