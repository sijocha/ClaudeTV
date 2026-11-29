package com.nuvio.app.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathBuilder
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.unit.dp

/** Icônes au trait fin et chanfreiné du thème Moire (grille 24×24). */
object MoireIcons {

    private fun icon(name: String, block: PathBuilder.() -> Unit): ImageVector =
        ImageVector.Builder(
            name = name,
            defaultWidth = 24.dp,
            defaultHeight = 24.dp,
            viewportWidth = 24f,
            viewportHeight = 24f,
        ).path(
            fill = null,
            stroke = SolidColor(Color.White),
            strokeLineWidth = 1.4f,
            strokeLineCap = StrokeCap.Square,
            strokeLineJoin = StrokeJoin.Miter,
            pathBuilder = block,
        ).build()

    private fun PathBuilder.circle(cx: Float, cy: Float, r: Float) {
        moveTo(cx - r, cy)
        arcTo(r, r, 0f, false, true, cx + r, cy)
        arcTo(r, r, 0f, false, true, cx - r, cy)
        close()
    }

    /** Accueil : deux cercles décalés qui se croisent (le motif moiré). */
    val Home: ImageVector by lazy {
        icon("MoireHome") {
            circle(9.5f, 12f, 6f)
            circle(14.5f, 12f, 6f)
            circle(9.5f, 12f, 3f)
            circle(14.5f, 12f, 3f)
        }
    }

    /** Recherche : loupe octogonale chanfreinée. */
    val Search: ImageVector by lazy {
        icon("MoireSearch") {
            moveTo(8f, 3.5f); lineTo(13f, 3.5f); lineTo(16.5f, 7f); lineTo(16.5f, 12f)
            lineTo(13f, 15.5f); lineTo(8f, 15.5f); lineTo(4.5f, 12f); lineTo(4.5f, 7f); close()
            moveTo(15.5f, 15f); lineTo(20.5f, 20f)
        }
    }

    /** Ma liste : trois barres dont la première est chanfreinée. */
    val Library: ImageVector by lazy {
        icon("MoireLibrary") {
            moveTo(6f, 5f); lineTo(20f, 5f); lineTo(20f, 7f); lineTo(4f, 7f); close()
            moveTo(4f, 12f); lineTo(20f, 12f)
            moveTo(4f, 17f); lineTo(14f, 17f)
            moveTo(17f, 15.5f); lineTo(17f, 18.5f)
            moveTo(15.5f, 17f); lineTo(18.5f, 17f)
        }
    }

    /** Réglages : écrou hexagonal et noyau. */
    val Settings: ImageVector by lazy {
        icon("MoireSettings") {
            moveTo(12f, 3f); lineTo(19.8f, 7.5f); lineTo(19.8f, 16.5f)
            lineTo(12f, 21f); lineTo(4.2f, 16.5f); lineTo(4.2f, 7.5f); close()
            circle(12f, 12f, 3f)
        }
    }
}
