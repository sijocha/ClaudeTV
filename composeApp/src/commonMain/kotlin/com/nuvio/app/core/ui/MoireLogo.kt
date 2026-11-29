package com.nuvio.app.core.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.orbitron_bold
import org.jetbrains.compose.resources.Font
import kotlin.math.PI
import kotlin.math.sin

/*
 * Identité Moire, reprise du concept webapp (web/js/brand.js et web/css/app.css) :
 * - le cercle de moirage : deux réseaux d'anneaux concentriques qui dérivent l'un sur l'autre ;
 * - le mot MOIRE dont les lettres se déroulent une à une depuis le cercle, avec une trame moirée ;
 * - le chargement : le cercle qui « respire ».
 */

private const val MARK_VIEWBOX = 140f
private const val MARK_CLIP_RADIUS = 62f
private const val MARK_RING_START = 3f
private const val MARK_RING_END = 90f
private const val MARK_RING_STEP = 5.2f

/** Cercle de moirage animé. [speed] > 1 accélère la dérive (l'intro l'utilise à 5 s / 3 s). */
@Composable
fun MoireMark(
    modifier: Modifier = Modifier,
    size: Dp = 40.dp,
    color: Color = Color.Unspecified,
    background: Color = Color.Unspecified,
    animated: Boolean = LocalScreenActive.current,
    speed: Float = 1f,
) {
    val ink = if (color == Color.Unspecified) MaterialTheme.nuvio.colors.textPrimary else color
    val fill = if (background == Color.Unspecified) Color.Transparent else background
    val transition = rememberInfiniteTransition(label = "moire_mark")
    // mmShift : translate(-7, -2) <-> translate(7, 3), 5 s, aller-retour
    val shiftBAnim = transition.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                tween((2500 / speed).toInt().coerceAtLeast(200), easing = FastOutSlowInEasing),
                RepeatMode.Reverse,
            ),
            label = "mm_b",
        )
    val shiftB = if (animated) shiftBAnim.value else 0.5f
    // mmShift2 : translate(1, 1) scale(1) <-> translate(-2, 0) scale(1.03), 7 s, aller-retour
    val shiftAAnim = transition.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                tween((3500 / speed).toInt().coerceAtLeast(200), easing = FastOutSlowInEasing),
                RepeatMode.Reverse,
            ),
            label = "mm_a",
        )
    val shiftA = if (animated) shiftAAnim.value else 0f

    Canvas(modifier = modifier.size(size)) {
        val unit = this.size.minDimension / MARK_VIEWBOX
        val c = Offset(this.size.width / 2f, this.size.height / 2f)
        val ringStroke = Stroke(width = 2f * unit)
        if (fill != Color.Transparent) {
            drawCircle(color = fill, radius = 64f * unit, center = c)
        }
        val clip = Path().apply {
            addOval(
                androidx.compose.ui.geometry.Rect(
                    center = c,
                    radius = MARK_CLIP_RADIUS * unit,
                ),
            )
        }
        val ringColor = ink.copy(alpha = ink.alpha * 0.9f)
        clipPath(clip) {
            // Réseau A
            val ax = (1f + (-3f) * shiftA) * unit
            val ay = (1f - shiftA) * unit
            val aScale = 1f + 0.03f * shiftA
            translate(ax, ay) {
                scale(aScale, pivot = c) {
                    var r = MARK_RING_START
                    while (r <= MARK_RING_END) {
                        drawCircle(ringColor, radius = r * unit, center = c, style = ringStroke)
                        r += MARK_RING_STEP
                    }
                }
            }
            // Réseau B
            val bx = (-7f + 14f * shiftB) * unit
            val by = (-2f + 5f * shiftB) * unit
            translate(bx, by) {
                var r = MARK_RING_START
                while (r <= MARK_RING_END) {
                    drawCircle(ringColor, radius = r * unit, center = c, style = ringStroke)
                    r += MARK_RING_STEP
                }
            }
        }
        drawCircle(
            color = ink,
            radius = MARK_CLIP_RADIUS * unit,
            center = c,
            style = Stroke(width = 4f * unit),
        )
    }
}

private val MoireTitleFont: FontFamily
    @Composable
    get() = FontFamily(Font(Res.font.orbitron_bold, FontWeight.Bold))

/**
 * Le mot MOIRE. Avec [unroll], chaque lettre sort de derrière la précédente (la première de
 * derrière le cercle) avec une trame moirée, puis se stabilise, comme l'intro du concept.
 */
@Composable
fun MoireWordmark(
    modifier: Modifier = Modifier,
    fontSize: TextUnit = 28.sp,
    color: Color = Color.Unspecified,
    unroll: Boolean = false,
    startDelayMillis: Int = 300,
) {
    val ink = if (color == Color.Unspecified) MaterialTheme.nuvio.colors.textPrimary else color
    val letters = "MOIRE"
    val style = TextStyle(
        fontFamily = MoireTitleFont,
        fontWeight = FontWeight.Bold,
        fontSize = fontSize,
        letterSpacing = 0.06.em,
        color = ink,
    )
    Row(
        modifier = modifier.clipToBounds(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        letters.forEachIndexed { index, ch ->
            MoireLetter(
                char = ch.toString(),
                style = style,
                unroll = unroll,
                delayMillis = startDelayMillis + index * 340,
            )
        }
    }
}

private val UnrollEasing = CubicBezierEasing(0.45f, 0f, 0.2f, 1f)

@Composable
private fun MoireLetter(
    char: String,
    style: TextStyle,
    unroll: Boolean,
    delayMillis: Int,
) {
    // progress : 0 = cachée derrière la lettre précédente, 1 = en place.
    val progress = remember { Animatable(if (unroll) 0f else 1f) }
    // weave : épaisseur de la trame (0 = trame fine, 1 = lettre pleine).
    val weave = remember { Animatable(if (unroll) 0f else 1f) }
    val phase = rememberInfiniteTransition(label = "moire_letter_phase").animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(600)),
        label = "phase",
    )
    LaunchedEffect(unroll) {
        if (!unroll) return@LaunchedEffect
        delay(delayMillis.toLong())
        progress.animateTo(1f, tween(1150, easing = UnrollEasing))
        weave.animateTo(1f, tween(380))
    }
    Box(
        modifier = Modifier
            .graphicsLayer {
                translationX = -(1f - progress.value) * size.width * 1.1f
                alpha = if (progress.value <= 0f) 0f else 1f
                compositingStrategy = CompositingStrategy.Offscreen
            }
            .drawWithContent {
                drawContent()
                val w = weave.value
                if (w >= 1f) return@drawWithContent
                // Deux trames de bandes qui se croisent : seule leur union laisse voir la lettre.
                val em = style.fontSize.toPx()
                val line = em * (0.085f + (0.24f - 0.085f) * w)
                val p1 = em * 0.2f
                val p2 = em * 0.235f
                val shift = phase.value
                val mask = Color.Black
                val stripes = Path()
                var x = -this.size.height - p1 + shift * p1
                while (x < this.size.width + this.size.height) {
                    stripes.addRect(androidx.compose.ui.geometry.Rect(x, 0f, x + line, this.size.height))
                    x += p1
                }
                // Trame inclinée (72°) : on l'approxime par des parallélogrammes.
                val tilt = this.size.height * 0.325f
                var x2 = -this.size.height - p2 - shift * p2
                while (x2 < this.size.width + this.size.height) {
                    stripes.moveTo(x2, this.size.height)
                    stripes.lineTo(x2 + line, this.size.height)
                    stripes.lineTo(x2 + line + tilt, 0f)
                    stripes.lineTo(x2 + tilt, 0f)
                    stripes.close()
                    x2 += p2
                }
                drawPath(stripes, color = mask, blendMode = BlendMode.DstIn)
            },
    ) {
        Text(text = char, style = style, maxLines = 1, softWrap = false)
    }
}

/** Cercle et mot côte à côte : en-têtes, pied des réglages. */
@Composable
fun MoireLogo(
    modifier: Modifier = Modifier,
    markSize: Dp = 32.dp,
    fontSize: TextUnit = 22.sp,
    color: Color = Color.Unspecified,
    unroll: Boolean = false,
    speed: Float = 1f,
) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Start,
    ) {
        MoireMark(size = markSize, color = color, speed = speed)
        Spacer(Modifier.width(markSize * 0.3f))
        MoireWordmark(fontSize = fontSize, color = color, unroll = unroll)
    }
}

/** Indicateur de chargement : le cercle de moirage qui respire (léger battement d'échelle). */
@Composable
fun MoireLoader(
    modifier: Modifier = Modifier,
    size: Dp = 40.dp,
    color: Color = Color.Unspecified,
    active: Boolean = LocalScreenActive.current,
) {
    val breathAnim = rememberInfiniteTransition(label = "moire_loader").animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(2600), RepeatMode.Restart),
            label = "breath",
        )
    val breath = if (active) breathAnim.value else 0f
    val s = 1f + 0.06f * sin(breath * 2f * PI.toFloat())
    Box(
        modifier = modifier
            .size(size)
            .graphicsLayer {
                scaleX = s
                scaleY = s
                alpha = 0.85f + 0.15f * s.coerceIn(0f, 1f)
            },
        contentAlignment = Alignment.Center,
    ) {
        MoireMark(size = size, color = color, animated = active, speed = 2.2f)
    }
}
