package com.nuvio.app.core.ui

import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.theme_amber
import nuvio.composeapp.generated.resources.theme_crimson
import nuvio.composeapp.generated.resources.theme_emerald
import nuvio.composeapp.generated.resources.theme_ocean
import nuvio.composeapp.generated.resources.theme_rose
import nuvio.composeapp.generated.resources.theme_violet
import nuvio.composeapp.generated.resources.theme_white
import nuvio.composeapp.generated.resources.theme_gold
import nuvio.composeapp.generated.resources.theme_jade
import nuvio.composeapp.generated.resources.theme_rose_gold
import nuvio.composeapp.generated.resources.theme_arctic_blue
import nuvio.composeapp.generated.resources.theme_graphite
import nuvio.composeapp.generated.resources.theme_custom
import nuvio.composeapp.generated.resources.theme_moire
import nuvio.composeapp.generated.resources.theme_moire_light
import nuvio.composeapp.generated.resources.theme_moireflix
import org.jetbrains.compose.resources.StringResource

enum class AppTheme {
    MOIRE,
    MOIRE_LIGHT,
    MOIREFLIX,
    GOLD,
    JADE,
    ROSE_GOLD,
    ARCTIC_BLUE,
    GRAPHITE,
    CUSTOM,
    CRIMSON,
    OCEAN,
    VIOLET,
    EMERALD,
    AMBER,
    ROSE,
    WHITE,
}

val AppTheme.labelRes: StringResource
    get() = when (this) {
        AppTheme.MOIRE -> Res.string.theme_moire
        AppTheme.MOIRE_LIGHT -> Res.string.theme_moire_light
        AppTheme.MOIREFLIX -> Res.string.theme_moireflix
        AppTheme.GOLD -> Res.string.theme_gold
        AppTheme.JADE -> Res.string.theme_jade
        AppTheme.ROSE_GOLD -> Res.string.theme_rose_gold
        AppTheme.ARCTIC_BLUE -> Res.string.theme_arctic_blue
        AppTheme.GRAPHITE -> Res.string.theme_graphite
        AppTheme.CUSTOM -> Res.string.theme_custom
        AppTheme.CRIMSON -> Res.string.theme_crimson
        AppTheme.OCEAN -> Res.string.theme_ocean
        AppTheme.VIOLET -> Res.string.theme_violet
        AppTheme.EMERALD -> Res.string.theme_emerald
        AppTheme.AMBER -> Res.string.theme_amber
        AppTheme.ROSE -> Res.string.theme_rose
        AppTheme.WHITE -> Res.string.theme_white
    }

/** Famille visuelle d'un thème : formes, typographie et effets. */
enum class SkinStyle { NUVIO, MOIRE, MOIREFLIX }

val AppTheme.skinStyle: SkinStyle
    get() = when (this) {
        AppTheme.MOIRE, AppTheme.MOIRE_LIGHT -> SkinStyle.MOIRE
        AppTheme.MOIREFLIX -> SkinStyle.MOIREFLIX
        else -> SkinStyle.NUVIO
    }

/** Les trois thèmes du concept Moire. Les autres entrées servent de couleurs d'accent. */
val MoireBaseThemes: List<AppTheme> = listOf(AppTheme.MOIRE, AppTheme.MOIRE_LIGHT, AppTheme.MOIREFLIX)

val AppTheme.isBaseTheme: Boolean
    get() = this in MoireBaseThemes

/**
 * Choix d'apparence complet : un thème de base et, en option, une couleur d'accent prise
 * dans une autre palette (null = couleur propre au thème). Enregistré sous la forme
 * « THEME » ou « THEME+ACCENT » pour rester compatible avec les anciennes valeurs.
 */
data class ThemeSelection(
    val base: AppTheme,
    val accent: AppTheme? = null,
    val corners: CornerStyle = CornerStyle.AUTO,
) {
    fun encode(): String = buildString {
        append(base.name)
        if (accent != null) append('+').append(accent.name)
        if (corners != CornerStyle.AUTO) append('~').append(corners.name)
    }

    companion object {
        val Default = ThemeSelection(AppTheme.MOIRE)

        fun decode(raw: String?): ThemeSelection? {
            if (raw.isNullOrBlank()) return null
            val corners = raw.substringAfter('~', "")
                .let { name -> CornerStyle.entries.firstOrNull { it.name == name } } ?: CornerStyle.AUTO
            val parts = raw.substringBefore('~').split('+')
            val first = AppTheme.entries.firstOrNull { it.name == parts[0] } ?: return null
            val accent = parts.getOrNull(1)?.let { name -> AppTheme.entries.firstOrNull { it.name == name } }
            // Ancienne valeur Nuvio (Crimson, Ocean, personnalisé…) : thème Moire + cet accent.
            return if (first.isBaseTheme) {
                ThemeSelection(first, accent?.takeUnless { it.isBaseTheme }, corners)
            } else {
                ThemeSelection(AppTheme.MOIRE, first, corners)
            }
        }
    }
}
