package com.nuvio.tv.ui.theme

import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.CutCornerShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

@Immutable
data class NuvioRadiusTokens(
    val none: Dp,
    val xxs: Dp,
    val xs: Dp,
    val sm: Dp,
    val md: Dp,
    val lg: Dp,
    val xl: Dp,
    val xxl: Dp,
    val panel: Dp,
    val full: Dp
)

@Immutable
data class NuvioShapeTokens(
    val posterCard: Shape,
    val backdropCard: Shape,
    val collectionCard: Shape,
    val button: Shape,
    val iconButton: Shape,
    val chip: Shape,
    val badge: Shape,
    val dialog: Shape,
    val sidePanel: Shape,
    val sidebar: Shape,
    val navItem: Shape,
    val progress: Shape,
    val slider: Shape,
    val field: Shape,
    val menu: Shape,
    val circle: Shape
)

object NuvioRadii {
    val tokens = NuvioRadiusTokens(
        none = 0.dp,
        xxs = 2.dp,
        xs = 4.dp,
        sm = 8.dp,
        md = 12.dp,
        lg = 14.dp,
        xl = 16.dp,
        xxl = 20.dp,
        panel = 28.dp,
        full = 999.dp
    )
}

object NuvioShapes {
    // Moire : angles biseautés (coins coupés), comme le thème Moire de la webapp.
    val tokens = NuvioShapeTokens(
        posterCard = CutCornerShape(7.dp),
        backdropCard = CutCornerShape(9.dp),
        collectionCard = CutCornerShape(9.dp),
        button = CutCornerShape(8.dp),
        iconButton = CutCornerShape(8.dp),
        chip = CutCornerShape(8.dp),
        badge = CutCornerShape(NuvioRadii.tokens.xs),
        dialog = CutCornerShape(12.dp),
        sidePanel = CutCornerShape(14.dp),
        sidebar = CutCornerShape(14.dp),
        navItem = CutCornerShape(8.dp),
        progress = RoundedCornerShape(NuvioRadii.tokens.xxs),
        slider = RoundedCornerShape(NuvioRadii.tokens.full),
        field = CutCornerShape(8.dp),
        menu = CutCornerShape(10.dp),
        circle = CircleShape
    )
}
