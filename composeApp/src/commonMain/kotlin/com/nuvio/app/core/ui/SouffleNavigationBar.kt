package com.nuvio.app.core.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.sin

class SouffleItem(
    val label: String,
    val icon: ImageVector,
    val selected: Boolean,
    val onClick: () -> Unit,
)

/**
 * Menu « Souffle » du thème Moire : icônes seules, sans panneau ni cadre.
 * Derrière les icônes, deux réseaux d'anneaux concentriques se croisent et produisent un moiré.
 * Le premier réseau part du doigt (ou de l'onglet actif au repos), le second dérive lentement.
 * Pendant l'appui, l'icône visée reste stable et les autres ondulent ; on peut glisser
 * d'une icône à l'autre et relâcher pour choisir.
 */
@Composable
fun SouffleNavigationBar(
    items: List<SouffleItem>,
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = floatingNavigationBarPadding(),
    showLabels: Boolean = false,
) {
    if (items.isEmpty()) return
    val tokens = MaterialTheme.nuvio
    val ink = tokens.colors.textPrimary
    val background = tokens.colors.background
    val haptics = LocalHapticFeedback.current
    val density = LocalDensity.current
    val scope = rememberCoroutineScope()
    val currentItems by rememberUpdatedState(items)

    var widthPx by remember { mutableFloatStateOf(0f) }
    val selectedIndex = items.indexOfFirst { it.selected }.coerceAtLeast(0)
    var pressed by remember { mutableStateOf(false) }
    var targetIndex by remember { mutableIntStateOf(selectedIndex) }
    val originX = remember { Animatable(0f) }
    val pressLevel by animateFloatAsState(
        targetValue = if (pressed) 1f else 0f,
        animationSpec = tween(if (pressed) 180 else 620),
        label = "souffle_press",
    )
    // Onde : repart de zéro à chaque appui et à chaque changement d'icône visée.
    val wave = remember { Animatable(1f) }
    var time by remember { mutableFloatStateOf(0f) }

    fun slotCenter(index: Int): Float {
        val n = currentItems.size
        return if (n == 0 || widthPx == 0f) 0f else widthPx * (index + 0.5f) / n
    }
    fun indexAt(x: Float): Int {
        val n = currentItems.size
        if (n == 0 || widthPx == 0f) return 0
        return (x / widthPx * n).toInt().coerceIn(0, n - 1)
    }

    LaunchedEffect(selectedIndex, widthPx) {
        if (!pressed) {
            targetIndex = selectedIndex
            originX.animateTo(slotCenter(selectedIndex), spring(dampingRatio = 0.72f, stiffness = Spring.StiffnessLow))
        }
    }
    // Horloge lente pour la dérive du second réseau (uniquement quand on la voit bouger).
    LaunchedEffect(pressed) {
        var last = withFrameNanos { it }
        while (pressed || pressLevel > 0.01f) {
            withFrameNanos { now ->
                time += (now - last) / 1_000_000_000f
                last = now
            }
        }
    }

    val barHeight = 64.dp
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(contentPadding),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(barHeight)
                .onSizeChanged { widthPx = it.width.toFloat() }
                .pointerInput(Unit) {
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false)
                        pressed = true
                        var index = indexAt(down.position.x)
                        targetIndex = index
                        scope.launch { originX.snapTo(down.position.x) }
                        scope.launch { wave.snapTo(0f); wave.animateTo(1f, tween(900, easing = LinearEasing)) }
                        var cancelled = false
                        while (true) {
                            val event = awaitPointerEvent()
                            val change = event.changes.firstOrNull { it.id == down.id } ?: break
                            if (!change.pressed) break
                            val y = change.position.y
                            if (y < -size.height * 1.5f) { cancelled = true }
                            scope.launch { originX.snapTo(change.position.x.coerceIn(0f, size.width.toFloat())) }
                            val next = indexAt(change.position.x)
                            if (next != index) {
                                index = next
                                targetIndex = next
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                scope.launch { wave.snapTo(0f); wave.animateTo(1f, tween(900, easing = LinearEasing)) }
                            }
                            change.consume()
                        }
                        pressed = false
                        if (!cancelled) {
                            currentItems.getOrNull(index)?.onClick?.invoke()
                        }
                        scope.launch {
                            originX.animateTo(
                                slotCenter(if (cancelled) selectedIndex else index),
                                spring(dampingRatio = 0.72f, stiffness = Spring.StiffnessLow),
                            )
                        }
                    }
                },
        ) {
            // Voile de fond, bord haut flou.
            Canvas(Modifier.fillMaxSize()) {
                drawRect(
                    brush = Brush.verticalGradient(
                        0f to Color.Transparent,
                        0.55f to background.copy(alpha = 0.55f),
                        1f to background.copy(alpha = 0.82f),
                    ),
                    topLeft = Offset(0f, -size.height * 0.35f),
                    size = androidx.compose.ui.geometry.Size(size.width, size.height * 1.35f + 40f),
                )
            }
            // Anneaux de moiré.
            Canvas(Modifier.fillMaxSize()) {
                val cy = size.height / 2f
                val spacing = with(density) { 7.dp.toPx() }
                val stroke = with(density) { 1.dp.toPx() }
                val maxR = size.width * 0.62f
                val base = 0.06f + 0.10f * pressLevel
                val waveFront = wave.value * maxR
                val ox = originX.value
                // Le second réseau dérive autour du premier : c'est l'écart entre les deux qui crée le moiré.
                val drift = with(density) { 5.dp.toPx() } + with(density) { 3.dp.toPx() } * pressLevel
                val ox2 = ox + drift * sin(time * 0.9f)
                val oy2 = cy + drift * 0.6f * sin(time * 0.6f + 1.3f)
                fun rings(cx: Float, cyy: Float, phase: Float) {
                    var r = spacing * (0.5f + phase)
                    while (r < maxR) {
                        val fade = (1f - r / maxR)
                        // Pendant l'appui, l'onde avive les anneaux qu'elle traverse.
                        val boost = if (pressLevel > 0f) {
                            val d = (r - waveFront) / (spacing * 4f)
                            (1f - d * d).coerceAtLeast(0f) * 0.18f * pressLevel
                        } else 0f
                        val a = (base * fade * fade + boost).coerceIn(0f, 0.4f)
                        if (a > 0.004f) {
                            drawCircle(
                                color = ink.copy(alpha = a),
                                radius = r,
                                center = Offset(cx, cyy),
                                style = Stroke(width = stroke, cap = StrokeCap.Butt),
                            )
                        }
                        r += spacing
                    }
                }
                rings(ox, cy, 0f)
                rings(ox2, oy2, 0.35f)
            }
            Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                items.forEachIndexed { index, item ->
                    val isTarget = if (pressed) index == targetIndex else item.selected
                    val tint = when {
                        isTarget -> ink
                        else -> ink.copy(alpha = 0.42f)
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxSize()
                            .semantics {
                                role = Role.Tab
                                selected = item.selected
                                contentDescription = item.label
                                onClick { item.onClick(); true }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                      androidx.compose.foundation.layout.Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                      ) {
                        Icon(
                            imageVector = item.icon,
                            contentDescription = null,
                            tint = tint,
                            modifier = Modifier
                                .size(26.dp)
                                .graphicsLayer {
                                    // Les icônes non visées ondulent pendant l'appui ; la visée reste stable.
                                    if (!isTarget && pressLevel > 0f) {
                                        val k = pressLevel
                                        val t = time * 2f * PI.toFloat()
                                        translationX = sin(t * 0.83f + index * 1.7f) * 1.6.dp.toPx() * k
                                        translationY = sin(t * 1.21f + index * 2.3f) * 1.2.dp.toPx() * k
                                        rotationZ = sin(t * 0.67f + index) * 2.5f * k
                                        alpha = 1f - 0.25f * k
                                    }
                                },
                        )
                        if (showLabels) {
                            androidx.compose.material3.Text(
                                text = item.label,
                                color = tint,
                                fontSize = 10.sp,
                                maxLines = 1,
                                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                                modifier = Modifier.padding(top = 3.dp),
                            )
                        }
                      }
                    }
                }
            }
        }
    }
}
