package com.nuvio.app.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance

data class ThemeColorPalette(
    val secondary: Color,
    val secondaryVariant: Color,
    val accentGradient: List<Color> = listOf(secondary),
    val nativeAccentHex: String,
    val onSecondary: Color = Color.White,
    val onSecondaryVariant: Color = Color.White,
    val focusRing: Color,
    val focusBackground: Color,
    val background: Color = Color(0xFF0D0D0D),
    val backgroundElevated: Color = Color(0xFF1A1A1A),
    val backgroundCard: Color = Color(0xFF242424),
    /** Thème clair : textes sombres sur fond clair. */
    val isLight: Boolean = false,
)

/**
 * Applique la couleur d'accent d'une autre palette sur un thème de base, en gardant
 * ses fonds. Sur un thème clair, un accent trop pâle est foncé pour rester lisible.
 */
fun ThemeColorPalette.withAccent(accent: ThemeColorPalette): ThemeColorPalette {
    fun readable(color: Color): Color =
        if (isLight && color.luminance() > 0.6f) lerp(color, Color.Black, 0.55f) else color
    val main = readable(accent.secondary)
    val variant = readable(accent.secondaryVariant)
    fun on(color: Color) = if (color.luminance() > 0.45f) Color(0xFF111111) else Color.White
    return copy(
        secondary = main,
        secondaryVariant = variant,
        accentGradient = accent.accentGradient.map(::readable),
        nativeAccentHex = accent.nativeAccentHex,
        onSecondary = on(main),
        onSecondaryVariant = on(variant),
        focusRing = if (isLight) main else accent.focusRing,
        focusBackground = lerp(backgroundCard, main, if (isLight) 0.16f else 0.22f),
    )
}

object ThemeColors {

    /** Moire sombre : monochrome techno, noir profond et blanc cassé. */
    val Moire = ThemeColorPalette(
        secondary = Color(0xFFECECE8),
        secondaryVariant = Color(0xFF8C8C88),
        accentGradient = listOf(Color(0xFFFFFFFF), Color(0xFFECECE8), Color(0xFF8C8C88)),
        nativeAccentHex = "#ECECE8",
        onSecondary = Color(0xFF0A0A0A),
        onSecondaryVariant = Color(0xFF0A0A0A),
        focusRing = Color(0xFFFFFFFF),
        focusBackground = Color(0xFF262626),
        background = Color(0xFF080808),
        backgroundElevated = Color(0xFF121212),
        backgroundCard = Color(0xFF1A1A1A),
    )

    /** Moire clair : papier, encre noire et accents monochromes. */
    val MoireLight = ThemeColorPalette(
        secondary = Color(0xFF1B1B1B),
        secondaryVariant = Color(0xFF575651),
        accentGradient = listOf(Color(0xFF000000), Color(0xFF1B1B1B), Color(0xFF575651)),
        nativeAccentHex = "#1B1B1B",
        onSecondary = Color(0xFFF7F6F2),
        onSecondaryVariant = Color(0xFFF7F6F2),
        focusRing = Color(0xFF151515),
        focusBackground = Color(0xFFDDDBD5),
        background = Color(0xFFF2F1EE),
        backgroundElevated = Color(0xFFFBFAF7),
        backgroundCard = Color(0xFFE8E6E1),
        isLight = true,
    )

    /** MoireFlix : verre sombre, accent rouge. */
    val MoireFlix = ThemeColorPalette(
        secondary = Color(0xFFE50914),
        secondaryVariant = Color(0xFFB20710),
        accentGradient = listOf(Color(0xFFFF4D57), Color(0xFFE50914), Color(0xFFB20710)),
        nativeAccentHex = "#E50914",
        onSecondary = Color.White,
        onSecondaryVariant = Color.White,
        focusRing = Color(0xFFFFFFFF),
        focusBackground = Color(0xFF3A1416),
        background = Color(0xFF0A0A0C),
        backgroundElevated = Color(0xFF17171B),
        backgroundCard = Color(0xFF1F1F25),
    )

    val Gold = ThemeColorPalette(
        secondary = Color(0xFFE8A91C),
        secondaryVariant = Color(0xFF9A6200),
        accentGradient = listOf(
            Color(0xFF8A5700),
            Color(0xFFE8A91C),
            Color(0xFFFFF1A8),
            Color(0xFFFFD45C),
            Color(0xFF9A6200),
        ),
        nativeAccentHex = "#FFD45C",
        onSecondary = Color(0xFF111111),
        onSecondaryVariant = Color.White,
        focusRing = Color(0xFFFFD45C),
        focusBackground = Color(0xFF3D2D1A),
        background = Color(0xFF0F0E0B),
        backgroundElevated = Color(0xFF1D1A14),
        backgroundCard = Color(0xFF262116),
    )

    val Jade = ThemeColorPalette(
        secondary = Color(0xFF22D37C),
        secondaryVariant = Color(0xFF0BBF9A),
        accentGradient = listOf(Color(0xFF7BF08D), Color(0xFF22D37C), Color(0xFF0BBF9A)),
        nativeAccentHex = "#7BF08D",
        onSecondary = Color(0xFF111111),
        onSecondaryVariant = Color(0xFF111111),
        focusRing = Color(0xFF7BF08D),
        focusBackground = Color(0xFF153A2C),
        background = Color(0xFF0B0F0D),
        backgroundElevated = Color(0xFF141D18),
        backgroundCard = Color(0xFF16251D),
    )

    val RoseGold = ThemeColorPalette(
        secondary = Color(0xFFEC70A9),
        secondaryVariant = Color(0xFFB75AFF),
        accentGradient = listOf(Color(0xFFB75AFF), Color(0xFFEC70A9), Color(0xFFFFB37A)),
        nativeAccentHex = "#FFB37A",
        onSecondary = Color(0xFF111111),
        onSecondaryVariant = Color.White,
        focusRing = Color(0xFFFFB37A),
        focusBackground = Color(0xFF442037),
        background = Color(0xFF100C0F),
        backgroundElevated = Color(0xFF1F161D),
        backgroundCard = Color(0xFF281A24),
    )

    val ArcticBlue = ThemeColorPalette(
        secondary = Color(0xFF3185F5),
        secondaryVariant = Color(0xFF4D55E8),
        accentGradient = listOf(Color(0xFF4DE3FF), Color(0xFF3185F5), Color(0xFF4D55E8)),
        nativeAccentHex = "#4DE3FF",
        onSecondary = Color.White,
        onSecondaryVariant = Color.White,
        focusRing = Color(0xFF4DE3FF),
        focusBackground = Color(0xFF172844),
        background = Color(0xFF0B0E14),
        backgroundElevated = Color(0xFF141A24),
        backgroundCard = Color(0xFF161E2A),
    )

    val Graphite = ThemeColorPalette(
        secondary = Color(0xFFAAB2BE),
        secondaryVariant = Color(0xFF687381),
        accentGradient = listOf(Color(0xFFF3F5F7), Color(0xFFAAB2BE), Color(0xFF687381)),
        nativeAccentHex = "#F3F5F7",
        onSecondary = Color(0xFF111111),
        onSecondaryVariant = Color(0xFFFFFFFF),
        focusRing = Color(0xFFF3F5F7),
        focusBackground = Color(0xFF30343A),
        background = Color(0xFF0C0D0F),
        backgroundElevated = Color(0xFF17191D),
        backgroundCard = Color(0xFF20242A),
    )

    val Crimson = ThemeColorPalette(
        secondary = Color(0xFFE53935),
        secondaryVariant = Color(0xFFC62828),
        nativeAccentHex = "#E53935",
        focusRing = Color(0xFFFF5252),
        focusBackground = Color(0xFF3D1A1A),
        background = Color(0xFF0D0D0D),
        backgroundElevated = Color(0xFF1A1A1A),
        backgroundCard = Color(0xFF241A1A),
    )

    val Ocean = ThemeColorPalette(
        secondary = Color(0xFF1E88E5),
        secondaryVariant = Color(0xFF1565C0),
        nativeAccentHex = "#1E88E5",
        focusRing = Color(0xFF42A5F5),
        focusBackground = Color(0xFF1A2D3D),
        background = Color(0xFF0D0D0F),
        backgroundElevated = Color(0xFF1A1A1E),
        backgroundCard = Color(0xFF1A1F24),
    )

    val Violet = ThemeColorPalette(
        secondary = Color(0xFF8E24AA),
        secondaryVariant = Color(0xFF6A1B9A),
        nativeAccentHex = "#8E24AA",
        focusRing = Color(0xFFAB47BC),
        focusBackground = Color(0xFF2D1A3D),
        background = Color(0xFF0D0D0F),
        backgroundElevated = Color(0xFF1A1A1E),
        backgroundCard = Color(0xFF1F1A24),
    )

    val Emerald = ThemeColorPalette(
        secondary = Color(0xFF43A047),
        secondaryVariant = Color(0xFF2E7D32),
        nativeAccentHex = "#43A047",
        focusRing = Color(0xFF66BB6A),
        focusBackground = Color(0xFF1A3D1E),
        background = Color(0xFF0D0D0D),
        backgroundElevated = Color(0xFF1A1A1A),
        backgroundCard = Color(0xFF1A241A),
    )

    val Amber = ThemeColorPalette(
        secondary = Color(0xFFFB8C00),
        secondaryVariant = Color(0xFFEF6C00),
        nativeAccentHex = "#FB8C00",
        focusRing = Color(0xFFFFA726),
        focusBackground = Color(0xFF3D2D1A),
        background = Color(0xFF0F0D0D),
        backgroundElevated = Color(0xFF1E1A1A),
        backgroundCard = Color(0xFF24201A),
    )

    val Rose = ThemeColorPalette(
        secondary = Color(0xFFD81B60),
        secondaryVariant = Color(0xFFC2185B),
        nativeAccentHex = "#D81B60",
        focusRing = Color(0xFFEC407A),
        focusBackground = Color(0xFF3D1A2D),
        background = Color(0xFF0D0D0D),
        backgroundElevated = Color(0xFF1A1A1A),
        backgroundCard = Color(0xFF241A1F),
    )

    val White = ThemeColorPalette(
        secondary = Color(0xFFF5F5F5),
        secondaryVariant = Color(0xFFE0E0E0),
        nativeAccentHex = "#F5F5F5",
        onSecondary = Color(0xFF111111),
        onSecondaryVariant = Color(0xFF111111),
        focusRing = Color(0xFFFFFFFF),
        focusBackground = Color(0xFF303030),
        background = Color(0xFF0D0D0D),
        backgroundElevated = Color(0xFF1A1A1A),
        backgroundCard = Color(0xFF222222),
    )

    fun getColorPalette(
        theme: AppTheme,
        customColors: CustomThemeColors = CustomThemeColors.Default,
    ): ThemeColorPalette = when (theme) {
        AppTheme.CUSTOM -> customColors.toColorPalette()
        AppTheme.MOIRE -> Moire
        AppTheme.MOIRE_LIGHT -> MoireLight
        AppTheme.MOIREFLIX -> MoireFlix
        AppTheme.GOLD -> Gold
        AppTheme.JADE -> Jade
        AppTheme.ROSE_GOLD -> RoseGold
        AppTheme.ARCTIC_BLUE -> ArcticBlue
        AppTheme.GRAPHITE -> Graphite
        AppTheme.CRIMSON -> Crimson
        AppTheme.OCEAN -> Ocean
        AppTheme.VIOLET -> Violet
        AppTheme.EMERALD -> Emerald
        AppTheme.AMBER -> Amber
        AppTheme.ROSE -> Rose
        AppTheme.WHITE -> White
    }
}

/** Palette finale d'un choix d'apparence (thème de base + accent éventuel). */
fun ThemeSelection.palette(customColors: CustomThemeColors = CustomThemeColors.Default): ThemeColorPalette {
    val basePalette = ThemeColors.getColorPalette(base, customColors)
    val accentTheme = accent ?: return basePalette
    return basePalette.withAccent(ThemeColors.getColorPalette(accentTheme, customColors))
}
