package com.nuvio.app.core.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import kotlin.random.Random

/**
 * Grain fixe du thème Moire : une texture de bruit fine posée sur toute l'interface,
 * sans animation. Les autres familles n'ont pas de grain.
 */
@Composable
internal fun SkinBackdrop(skin: SkinStyle, content: @Composable () -> Unit) {
    if (skin != SkinStyle.MOIRE) {
        content()
        return
    }
    val grain = remember { grainBrush() }
    Box(
        modifier = Modifier.drawWithContent {
            drawContent()
            drawRect(brush = grain, alpha = 0.045f)
        },
    ) {
        content()
    }
}

private fun grainBrush(): ShaderBrush {
    val side = 160
    val bitmap = ImageBitmap(side, side)
    val canvas = Canvas(bitmap)
    val paint = Paint()
    val random = Random(0x6D6F6972)
    for (y in 0 until side) {
        for (x in 0 until side) {
            val v = random.nextFloat()
            if (v < 0.5f) continue
            val shade = if (random.nextBoolean()) Color.White else Color.Black
            paint.color = shade.copy(alpha = (v - 0.5f) * 2f)
            canvas.drawRect(x.toFloat(), y.toFloat(), x + 1f, y + 1f, paint)
        }
    }
    return ShaderBrush(ImageShader(bitmap, TileMode.Repeated, TileMode.Repeated))
}
