import { theme, type ThemeConfig } from 'antd';

export type EditorialThemeMode = 'light' | 'dark';

const FONT_FAMILY = "'Be Vietnam Pro', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function createEditorialTheme(mode: EditorialThemeMode = 'light'): ThemeConfig {
  const isDark = mode === 'dark';

  const canvas = isDark ? '#140F1F' : '#F8F7F4';
  const surface = isDark ? '#1D152C' : '#FFFFFF';
  const surfaceElevated = isDark ? '#251C38' : '#F2EFE8';
  const textPrimary = isDark ? '#F3F0F8' : '#242131';
  const textSecondary = isDark ? '#B8B0C8' : '#5E586E';
  const border = isDark ? '#312647' : '#E5E1DA';
  const borderSecondary = isDark ? '#281F3B' : '#EFECE5';
  const accentAction = '#6D28D9';
  const accentActionHover = isDark ? '#7C3AED' : '#5B21B6';
  const accentText = isDark ? '#B6A0E5' : '#6D28D9';
  const accentSoft = isDark ? '#2A1F3F' : '#EDE7F6';

  return {
    algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: accentAction,
      colorPrimaryHover: accentActionHover,
      colorLink: accentText,
      colorLinkHover: isDark ? '#D0C2F2' : '#5B21B6',
      colorInfo: isDark ? '#60A5FA' : '#1D4ED8',
      colorSuccess: isDark ? '#4ADE80' : '#216B50',
      colorWarning: isDark ? '#FBBF24' : '#9A5B00',
      colorError: isDark ? '#F87171' : '#B91C1C',
      // Keep status surfaces aligned with tokens.css. Generating palettes from
      // our darker status colors produces muddy backgrounds in the light theme.
      colorSuccessBg: isDark ? '#153226' : '#E8F3EE',
      colorSuccessBgHover: isDark ? '#245741' : '#D5EBDD',
      colorSuccessBorder: isDark ? '#245741' : '#B7DEC9',
      colorSuccessBorderHover: isDark ? '#4ADE80' : '#216B50',
      colorWarningBg: isDark ? '#352710' : '#FEF4E2',
      colorWarningBgHover: isDark ? '#5E4518' : '#FCE8C2',
      colorWarningBorder: isDark ? '#5E4518' : '#F5D69E',
      colorWarningBorderHover: isDark ? '#FBBF24' : '#9A5B00',
      colorErrorBg: isDark ? '#3B181E' : '#FEECEC',
      colorErrorBgHover: isDark ? '#6B2832' : '#FCDADA',
      colorErrorBorder: isDark ? '#6B2832' : '#F7BDBD',
      colorErrorBorderHover: isDark ? '#F87171' : '#B91C1C',
      colorInfoBg: isDark ? '#172744' : '#EBF2FE',
      colorInfoBgHover: isDark ? '#28467A' : '#DCE8FD',
      colorInfoBorder: isDark ? '#28467A' : '#BED5FA',
      colorInfoBorderHover: isDark ? '#60A5FA' : '#1D4ED8',
      borderRadius: 10,
      borderRadiusSM: 6,
      borderRadiusLG: 12,
      fontFamily: FONT_FAMILY,
      fontSize: 14,
      colorBgLayout: canvas,
      colorBgContainer: surface,
      colorBgElevated: surface,
      colorFillAlter: surfaceElevated,
      colorTextHeading: textPrimary,
      colorText: textPrimary,
      colorTextSecondary: textSecondary,
      colorBorder: border,
      colorBorderSecondary: borderSecondary,
      boxShadowSecondary: isDark
        ? '0 12px 28px rgba(0, 0, 0, 0.38)'
        : '0 8px 24px rgba(27, 17, 43, 0.08)',
    },
    components: {
      Button: {
        controlHeight: 36,
        controlHeightSM: 32,
        controlHeightLG: 42,
        paddingInline: 16,
        paddingInlineSM: 12,
        contentFontSize: 13.5,
        contentFontSizeSM: 13,
        borderRadius: 9,
        borderRadiusSM: 8,
        fontWeight: 600,
        colorPrimary: accentAction,
        colorPrimaryHover: accentActionHover,
        primaryColor: '#FFFFFF',
        defaultBg: surface,
        defaultBorderColor: isDark ? border : '#D8DFE9',
        defaultColor: textPrimary,
        defaultHoverBg: isDark ? surfaceElevated : '#FAF8FF',
        defaultHoverBorderColor: isDark ? accentText : '#C4B5FD',
        defaultHoverColor: accentText,
        defaultShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        primaryShadow: '0 3px 10px rgba(109, 40, 217, 0.22)',
      },
      Input: {
        borderRadius: 8,
        colorBgContainer: surface,
        colorBorder: border,
        activeBorderColor: accentText,
        hoverBorderColor: accentText,
      },
      Select: {
        controlHeight: 38,
        borderRadius: 10,
        borderRadiusLG: 12,
        colorBgContainer: surface,
        colorBorder: isDark ? border : '#D5DCE6',
        hoverBorderColor: isDark ? accentText : '#A78BFA',
        activeBorderColor: accentAction,
        optionPadding: '8px 12px',
        optionSelectedBg: accentSoft,
        optionSelectedColor: accentText,
      },
      Form: {
        labelColor: textPrimary,
        labelFontSize: 13,
        verticalLabelPadding: '0 0 6px',
      },
      Card: {
        colorBgContainer: surface,
        colorBorderSecondary: border,
        borderRadiusLG: 12,
        boxShadowTertiary: isDark
          ? '0 4px 14px rgba(0, 0, 0, 0.25)'
          : '0 2px 8px rgba(27, 17, 43, 0.04)',
      },
      Table: {
        borderRadius: 12,
        headerBg: surfaceElevated,
        headerColor: textSecondary,
        rowHoverBg: isDark ? '#251C38' : '#F8F7F4',
        borderColor: border,
      },
      Tag: {
        borderRadiusSM: 999,
        fontSizeSM: 12,
        lineHeightSM: 1.6,
      },
      Badge: {
        colorError: isDark ? '#F87171' : '#B91C1C',
      },
      Modal: {
        contentBg: surface,
        headerBg: surface,
        borderRadiusLG: 16,
      },
      Drawer: {
        colorBgElevated: surface,
      },
      Tooltip: {
        colorBgSpotlight: isDark ? '#2A1F3F' : '#1B112B',
        colorTextLightSolid: '#F3F0F8',
        borderRadius: 8,
      },
      Dropdown: {
        colorBgElevated: surface,
        borderRadiusLG: 10,
      },
      Tabs: {
        inkBarColor: accentText,
        itemSelectedColor: accentText,
        itemHoverColor: textPrimary,
        itemColor: textSecondary,
      },
      Menu: {
        itemBorderRadius: 8,
        itemSelectedBg: accentSoft,
        itemSelectedColor: accentText,
      },
      Pagination: {
        borderRadius: 8,
        itemActiveBg: surface,
      },
      DatePicker: {
        borderRadius: 8,
        colorBgContainer: surface,
        colorBorder: border,
        hoverBorderColor: accentText,
        activeBorderColor: accentText,
        cellActiveWithRangeBg: accentSoft,
        cellHoverBg: surfaceElevated,
      },
      Alert: {
        borderRadiusLG: 10,
      },
      Notification: {
        colorBgElevated: surface,
        borderRadiusLG: 12,
      },
    },
  };
}

export const themeConfig: ThemeConfig = createEditorialTheme('light');
