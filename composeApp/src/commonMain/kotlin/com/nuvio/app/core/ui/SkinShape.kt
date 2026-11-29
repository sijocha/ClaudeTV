package com.nuvio.app.core.ui

import androidx.compose.foundation.shape.CornerBasedShape
import androidx.compose.foundation.shape.CornerSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Immutable
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

/**
 * Famille visuelle active. Elle est fixée par [NuvioTheme] avant la composition ; un changement
 * de famille recrée toute l'interface (voir `key(skin)` dans NuvioTheme), donc les formes
 * relisent cette valeur à chaque calcul de contour.
 */
object Skin {
    var style: SkinStyle = SkinStyle.MOIRE
        internal set

    /** Forme des angles choisie par l'utilisateur (selon le thème, biseautés ou arrondis). */
    var corners: CornerStyle = CornerStyle.AUTO
        internal set

    /** Vrai quand les angles sont biseautés (ciselés) plutôt qu'arrondis. */
    val chamfered: Boolean
        get() = when (corners) {
            CornerStyle.CHAMFER -> true
            CornerStyle.ROUND -> false
            CornerStyle.AUTO -> style == SkinStyle.MOIRE
        }
}

/** Forme des angles des tuiles, cartes et boutons. */
enum class CornerStyle { AUTO, CHAMFER, ROUND }

/**
 * Forme utilisée partout à la place de RoundedCornerShape.
 * - Nuvio : coins arrondis d'origine.
 * - Moire : coins chanfreinés (ciselés), plus fins que l'arrondi qu'ils remplacent.
 * - MoireFlix : coins arrondis un peu plus généreux.
 */
@Immutable
class SkinShape internal constructor(private val base: CornerBasedShape) : Shape {

    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        return if (Skin.chamfered) {
            chamfer(size, layoutDirection, density)
        } else {
            base.createOutline(size, layoutDirection, density)
        }
    }

    private fun chamfer(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val maxCut = with(density) { 11.dp.toPx() }
        val half = minOf(size.width, size.height) / 2f
        fun cut(corner: CornerSize): Float {
            val r = corner.toPx(size, density)
            if (r <= 0f) return 0f
            return minOf(r * 0.6f, maxCut, half)
        }
        val rtl = layoutDirection == LayoutDirection.Rtl
        var tl = cut(base.topStart)
        var tr = cut(base.topEnd)
        var br = cut(base.bottomEnd)
        var bl = cut(base.bottomStart)
        if (rtl) {
            val a = tl; tl = tr; tr = a
            val b = bl; bl = br; br = b
        }
        if (tl + tr + br + bl == 0f) {
            return Outline.Rectangle(androidx.compose.ui.geometry.Rect(0f, 0f, size.width, size.height))
        }
        val w = size.width
        val h = size.height
        val path = Path().apply {
            moveTo(tl, 0f)
            lineTo(w - tr, 0f)
            lineTo(w, tr)
            lineTo(w, h - br)
            lineTo(w - br, h)
            lineTo(bl, h)
            lineTo(0f, h - bl)
            lineTo(0f, tl)
            close()
        }
        return Outline.Generic(path)
    }

    override fun equals(other: Any?): Boolean = other is SkinShape && other.base == base
    override fun hashCode(): Int = base.hashCode()
    override fun toString(): String = "SkinShape($base)"
}

fun SkinShape(size: Dp): SkinShape = SkinShape(RoundedCornerShape(size))
fun SkinShape(size: Float): SkinShape = SkinShape(RoundedCornerShape(size))
fun SkinShape(percent: Int): SkinShape = SkinShape(RoundedCornerShape(percent))
fun SkinShape(corner: CornerSize): SkinShape = SkinShape(RoundedCornerShape(corner))

fun SkinShape(
    topStart: Dp = 0.dp,
    topEnd: Dp = 0.dp,
    bottomEnd: Dp = 0.dp,
    bottomStart: Dp = 0.dp,
): SkinShape = SkinShape(RoundedCornerShape(topStart, topEnd, bottomEnd, bottomStart))

fun SkinShape(
    topStart: Float = 0f,
    topEnd: Float = 0f,
    bottomEnd: Float = 0f,
    bottomStart: Float = 0f,
): SkinShape = SkinShape(RoundedCornerShape(topStart, topEnd, bottomEnd, bottomStart))

fun SkinShape(
    topStartPercent: Int = 0,
    topEndPercent: Int = 0,
    bottomEndPercent: Int = 0,
    bottomStartPercent: Int = 0,
): SkinShape = SkinShape(RoundedCornerShape(topStartPercent, topEndPercent, bottomEndPercent, bottomStartPercent))

fun SkinShape(
    topStart: CornerSize,
    topEnd: CornerSize,
    bottomEnd: CornerSize,
    bottomStart: CornerSize,
): SkinShape = SkinShape(RoundedCornerShape(topStart, topEnd, bottomEnd, bottomStart))
