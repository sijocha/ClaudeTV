package com.nuvio.app.features.settings

import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.settings_nav_bar_style_adaptive
import nuvio.composeapp.generated.resources.settings_nav_bar_style_expanded
import nuvio.composeapp.generated.resources.settings_nav_bar_style_compact
import nuvio.composeapp.generated.resources.settings_nav_bar_style_classic
import nuvio.composeapp.generated.resources.settings_nav_position_bottom
import nuvio.composeapp.generated.resources.settings_nav_position_left
import nuvio.composeapp.generated.resources.settings_nav_position_top
import org.jetbrains.compose.resources.StringResource

enum class NavBarStyle(
    val key: String,
    val labelRes: StringResource,
) {
    ADAPTIVE("adaptive", Res.string.settings_nav_bar_style_adaptive),
    EXPANDED("expanded", Res.string.settings_nav_bar_style_expanded),
    COMPACT("compact", Res.string.settings_nav_bar_style_compact),
    CLASSIC("classic", Res.string.settings_nav_bar_style_classic),
    ;

    companion object {
        fun fromKey(key: String?): NavBarStyle =
            entries.firstOrNull { it.key.equals(key, ignoreCase = true) } ?: ADAPTIVE
    }
}

/** Position du menu principal (Moire) : en bas, en haut ou sur le côté gauche. */
enum class NavPosition(
    val key: String,
    val labelRes: StringResource,
) {
    BOTTOM("bottom", Res.string.settings_nav_position_bottom),
    TOP("top", Res.string.settings_nav_position_top),
    LEFT("left", Res.string.settings_nav_position_left),
    ;

    companion object {
        fun fromKey(key: String?): NavPosition =
            entries.firstOrNull { it.key.equals(key, ignoreCase = true) } ?: BOTTOM
    }
}
