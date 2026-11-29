package com.nuvio.app.core.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.LocalRippleConfiguration
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RippleConfiguration
import androidx.compose.material3.Typography
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.jetbrains_sans_bold
import nuvio.composeapp.generated.resources.jetbrains_sans_regular
import nuvio.composeapp.generated.resources.jetbrains_sans_semibold
import nuvio.composeapp.generated.resources.orbitron_bold
import nuvio.composeapp.generated.resources.orbitron_semibold
import nuvio.composeapp.generated.resources.plex_mono_medium
import nuvio.composeapp.generated.resources.plex_mono_regular
import nuvio.composeapp.generated.resources.space_grotesk_bold
import nuvio.composeapp.generated.resources.space_grotesk_medium
import nuvio.composeapp.generated.resources.space_grotesk_regular
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.dp
import androidx.compose.material3.Shapes
import androidx.compose.runtime.key
import org.jetbrains.compose.resources.Font

val LocalAppTheme = staticCompositionLocalOf { AppTheme.MOIRE }
val LocalThemePalette = staticCompositionLocalOf { ThemeColors.Moire }

val MaterialTheme.themePalette: ThemeColorPalette
    @Composable
    @ReadOnlyComposable
    get() = LocalThemePalette.current

/** Vrai sur Moire clair : les fonds sont clairs et l'encre est noire. */
val MaterialTheme.isLightTheme: Boolean
    @Composable
    @ReadOnlyComposable
    get() = LocalThemePalette.current.isLight

/** Fond « verre » des barres et menus flottants, sombre ou clair selon le thème. */
val MaterialTheme.floatingChrome: Color
    @Composable
    @ReadOnlyComposable
    get() = if (LocalThemePalette.current.isLight) Color(0xFFFBFAF7) else Color(0xFF1C1C1E)

val MaterialTheme.appTheme: AppTheme
    @Composable
    @ReadOnlyComposable
    get() = LocalAppTheme.current

private fun contentColorFor(background: Color): Color =
    if (background.luminance() > 0.5f) Color(0xFF111111) else Color(0xFFF5F7F8)

private fun buildColorScheme(palette: ThemeColorPalette, amoled: Boolean = false) =
    if (palette.isLight) {
        lightColorScheme(
            primary = palette.secondary,
            onPrimary = palette.onSecondary,
            primaryContainer = palette.focusBackground,
            onPrimaryContainer = contentColorFor(palette.focusBackground),
            secondary = palette.secondaryVariant,
            onSecondary = palette.onSecondaryVariant,
            background = palette.background,
            onBackground = LightInk,
            surface = palette.backgroundElevated,
            onSurface = LightInk,
            surfaceVariant = palette.backgroundCard,
            onSurfaceVariant = Color(0xFF575651),
            outline = Color(0xFFCFCCC5),
            error = Color(0xFFB3261E),
            onError = Color.White,
        )
    } else {
        darkColorScheme(
            primary = palette.secondary,
            onPrimary = palette.onSecondary,
            primaryContainer = palette.focusBackground,
            onPrimaryContainer = contentColorFor(palette.focusBackground),
            secondary = palette.secondaryVariant,
            onSecondary = palette.onSecondaryVariant,
            background = if (amoled) Color.Black else palette.background,
            onBackground = Color(0xFFF5F7F8),
            surface = palette.backgroundElevated,
            onSurface = Color(0xFFF5F7F8),
            surfaceVariant = palette.backgroundCard,
            onSurfaceVariant = Color(0xFF969CA3),
            outline = Color(0xFF252A2A),
            error = Color(0xFFE36A8A),
            onError = Color(0xFFFCE5EC),
        )
    }

internal val LightInk = Color(0xFF151515)

private val JetBrainsSans: FontFamily
    @Composable
    get() = FontFamily(
        Font(Res.font.jetbrains_sans_bold, FontWeight.Bold, FontStyle.Normal),
        Font(Res.font.jetbrains_sans_semibold, FontWeight.SemiBold, FontStyle.Normal),
        Font(Res.font.jetbrains_sans_regular, FontWeight.Normal, FontStyle.Normal),
    )

private val SpaceGrotesk: FontFamily
    @Composable
    get() = FontFamily(
        Font(Res.font.space_grotesk_bold, FontWeight.Bold, FontStyle.Normal),
        Font(Res.font.space_grotesk_bold, FontWeight.ExtraBold, FontStyle.Normal),
        Font(Res.font.space_grotesk_medium, FontWeight.SemiBold, FontStyle.Normal),
        Font(Res.font.space_grotesk_medium, FontWeight.Medium, FontStyle.Normal),
        Font(Res.font.space_grotesk_regular, FontWeight.Normal, FontStyle.Normal),
    )

private val Orbitron: FontFamily
    @Composable
    get() = FontFamily(
        Font(Res.font.orbitron_bold, FontWeight.Bold, FontStyle.Normal),
        Font(Res.font.orbitron_semibold, FontWeight.SemiBold, FontStyle.Normal),
        Font(Res.font.orbitron_semibold, FontWeight.Normal, FontStyle.Normal),
    )

private val PlexMono: FontFamily
    @Composable
    get() = FontFamily(
        Font(Res.font.plex_mono_medium, FontWeight.SemiBold, FontStyle.Normal),
        Font(Res.font.plex_mono_medium, FontWeight.Medium, FontStyle.Normal),
        Font(Res.font.plex_mono_regular, FontWeight.Normal, FontStyle.Normal),
    )

private data class SkinFonts(
    val body: FontFamily,
    val display: FontFamily,
    val label: FontFamily,
    val displaySpacing: androidx.compose.ui.unit.TextUnit? = null,
)

@Composable
private fun skinFonts(style: SkinStyle): SkinFonts = when (style) {
    SkinStyle.NUVIO -> JetBrainsSans.let { SkinFonts(it, it, it) }
    SkinStyle.MOIRE -> SkinFonts(
        body = SpaceGrotesk,
        display = Orbitron,
        label = PlexMono,
        displaySpacing = 0.6.sp,
    )
    SkinStyle.MOIREFLIX -> SpaceGrotesk.let { SkinFonts(it, it, it) }
}

private fun nuvioTypography(fonts: SkinFonts): Typography = Typography(
        displayLarge = TextStyle(
            fontFamily = fonts.display,
            fontSize = NuvioTokens.Type.pageDisplay,
            lineHeight = NuvioTokens.LineHeight.pageDisplay,
            fontWeight = FontWeight.Bold,
            letterSpacing = fonts.displaySpacing ?: NuvioTokens.LetterSpacing.pageDisplay,
        ),
        headlineLarge = TextStyle(
            fontFamily = fonts.display,
            fontSize = NuvioTokens.Type.headline,
            lineHeight = NuvioTokens.LineHeight.headline,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = fonts.displaySpacing ?: NuvioTokens.LetterSpacing.headline,
        ),
        titleLarge = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.titleSm,
            lineHeight = NuvioTokens.LineHeight.materialTitleLarge,
            fontWeight = FontWeight.SemiBold,
        ),
        titleMedium = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.bodyLg,
            lineHeight = NuvioTokens.LineHeight.bodyMd,
            fontWeight = FontWeight.SemiBold,
        ),
        bodyLarge = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.bodyApp,
            lineHeight = NuvioTokens.LineHeight.bodyApp,
            fontWeight = FontWeight.Normal,
        ),
        bodyMedium = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.bodyMd,
            lineHeight = NuvioTokens.LineHeight.bodyMd,
            fontWeight = FontWeight.Normal,
        ),
        labelLarge = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.bodyMd,
            lineHeight = NuvioTokens.LineHeight.bodySm,
            fontWeight = FontWeight.SemiBold,
        ),
        labelMedium = TextStyle(
            fontFamily = fonts.label,
            fontSize = NuvioTokens.Type.labelSm,
            lineHeight = NuvioTokens.LineHeight.labelXs,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = NuvioTokens.LetterSpacing.label,
        ),
    )

private fun nuvioTypeTokens(fonts: SkinFonts): NuvioTypeScale = NuvioTypeScale(
        labelXs = TextStyle(
            fontFamily = fonts.label,
            fontSize = NuvioTokens.Type.labelXs,
            lineHeight = NuvioTokens.LineHeight.labelXs,
            fontWeight = FontWeight.SemiBold,
        ),
        labelSm = TextStyle(
            fontFamily = fonts.label,
            fontSize = NuvioTokens.Type.labelSm,
            lineHeight = NuvioTokens.LineHeight.labelSm,
            fontWeight = FontWeight.SemiBold,
        ),
        bodySm = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.bodySm,
            lineHeight = NuvioTokens.LineHeight.bodySm,
            fontWeight = FontWeight.Normal,
        ),
        bodyMd = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.bodyMd,
            lineHeight = NuvioTokens.LineHeight.bodyMd,
            fontWeight = FontWeight.Normal,
        ),
        bodyLg = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.bodyLg,
            lineHeight = NuvioTokens.LineHeight.bodyLg,
            fontWeight = FontWeight.Normal,
        ),
        titleSm = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.titleSm,
            lineHeight = NuvioTokens.LineHeight.titleSm,
            fontWeight = FontWeight.SemiBold,
        ),
        titleMd = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.titleMd,
            lineHeight = NuvioTokens.LineHeight.titleMd,
            fontWeight = FontWeight.SemiBold,
        ),
        titleLg = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.titleLg,
            lineHeight = NuvioTokens.LineHeight.titleLg,
            fontWeight = FontWeight.SemiBold,
        ),
        displaySm = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.displaySm,
            lineHeight = NuvioTokens.LineHeight.displaySm,
            fontWeight = FontWeight.Bold,
        ),
        displayMd = TextStyle(
            fontFamily = fonts.body,
            fontSize = NuvioTokens.Type.displayMd,
            lineHeight = NuvioTokens.LineHeight.displayMd,
            fontWeight = FontWeight.Bold,
        ),
    )

private val NuvioRippleConfiguration = RippleConfiguration(
    color = Color.Black,
)

@Composable
fun NuvioTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    appTheme: AppTheme = AppTheme.MOIRE,
    accent: AppTheme? = null,
    corners: CornerStyle = CornerStyle.AUTO,
    amoled: Boolean = false,
    customThemeColors: CustomThemeColors = CustomThemeColors.Default,
    content: @Composable () -> Unit,
) {
    val palette = remember(appTheme, accent, customThemeColors) {
        ThemeSelection(appTheme, accent).palette(customThemeColors)
    }
    // Le noir AMOLED n'a pas de sens sur le thème clair.
    val useAmoled = amoled && !palette.isLight
    val colorScheme = buildColorScheme(palette, amoled = useAmoled)
    val tokens = defaultNuvioThemeTokens(palette, amoled = useAmoled, colorScheme = colorScheme)

    val skin = appTheme.skinStyle
    Skin.style = skin
    Skin.corners = corners
    val fonts = skinFonts(skin)
    val typography = remember(fonts) { nuvioTypography(fonts) }
    val typeTokens = remember(fonts) { nuvioTypeTokens(fonts) }
    val density = LocalDensity.current
    CompositionLocalProvider(
        LocalDensity provides Density(
            density = density.density,
            fontScale = 1f,
        ),
        LocalNuvioThemeTokens provides tokens,
        LocalNuvioTypeScale provides typeTokens,
        LocalRippleConfiguration provides NuvioRippleConfiguration,
        LocalAppTheme provides appTheme,
        LocalThemePalette provides palette,
    ) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = typography,
            shapes = remember(skin, corners) { skinMaterialShapes() },
        ) {
            // Changer de famille (Nuvio / Moire / MoireFlix) recrée l'interface pour que
            // toutes les formes et polices soient recalculées.
            key(skin, corners) {
                SkinBackdrop(skin) {
                    SkeletonAnimationProvider(content = content)
                }
            }
        }
    }
}

private fun skinMaterialShapes(): Shapes =
    if (Skin.chamfered) {
        Shapes(
            extraSmall = androidx.compose.foundation.shape.CutCornerShape(2.dp),
            small = androidx.compose.foundation.shape.CutCornerShape(4.dp),
            medium = androidx.compose.foundation.shape.CutCornerShape(7.dp),
            large = androidx.compose.foundation.shape.CutCornerShape(9.dp),
            extraLarge = androidx.compose.foundation.shape.CutCornerShape(11.dp),
        )
    } else {
        Shapes()
    }
