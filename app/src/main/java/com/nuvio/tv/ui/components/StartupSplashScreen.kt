package com.nuvio.tv.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.animation.core.animateFloat
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.unit.sp
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.crossfade
import com.nuvio.tv.R
import com.nuvio.tv.ui.theme.NuvioPrimitives
import com.nuvio.tv.ui.theme.NuvioTheme

@Composable
fun StartupSplashScreen(
    profileColorHex: String?,
    profileBackgroundUrl: String?,
    backgroundCacheKey: String? = null,
    skipGradient: Boolean = false,
    brandWordmarkRes: Int? = null,
    modifier: Modifier = Modifier
) {
    val avatarColor = remember(profileColorHex) {
        profileColorHex?.let {
            runCatching { Color(android.graphics.Color.parseColor(it)) }.getOrNull()
        } ?: NuvioPrimitives.blue500
    }

    Box(modifier = modifier.fillMaxSize().background(Color.Black)) {
        if (!profileBackgroundUrl.isNullOrBlank()) {
            val imageData: Any = if (profileBackgroundUrl.startsWith("file:")) {
                java.io.File(java.net.URI(profileBackgroundUrl))
            } else {
                profileBackgroundUrl
            }
            val request = ImageRequest.Builder(LocalContext.current)
                .data(imageData)
                .crossfade(false)
            if (backgroundCacheKey != null) {
                request.memoryCacheKey(backgroundCacheKey)
                    .diskCacheKey(backgroundCacheKey)
                    .placeholderMemoryCacheKey(backgroundCacheKey)
            }
            AsyncImage(
                model = request.build(),
                contentDescription = null,
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Crop
            )
        }
        // Moire : fond noir et cercle de moirage animé, comme le logo de la webapp.

        Column(
            modifier = Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            MoireAnimatedMark(modifier = Modifier.size(150.dp))
            Spacer(modifier = Modifier.height(NuvioTheme.spacing.xl))
            androidx.tv.material3.Text(
                text = "MOIRE",
                color = Color(0xFFF2F2EE),
                fontSize = 34.sp,
                letterSpacing = 10.sp,
                fontWeight = androidx.compose.ui.text.font.FontWeight.Bold
            )
        }
    }
}

/** Deux réseaux d'anneaux concentriques : l'un fixe, l'autre qui dérive lentement (effet moiré). */
@Composable
fun MoireAnimatedMark(modifier: Modifier = Modifier, color: Color = Color(0xFFECECE8)) {
    val transition = androidx.compose.animation.core.rememberInfiniteTransition(label = "moire")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2 * Math.PI).toFloat(),
        animationSpec = androidx.compose.animation.core.infiniteRepeatable<Float>(
            animation = androidx.compose.animation.core.tween<Float>(4200, easing = androidx.compose.animation.core.LinearEasing)
        ),
        label = "moirePhase"
    )
    androidx.compose.foundation.Canvas(modifier = modifier) {
        val k = size.minDimension / 140f
        val c = androidx.compose.ui.geometry.Offset(size.width / 2f, size.height / 2f)
        val clipRadius = 62f * k
        val ring = androidx.compose.ui.graphics.drawscope.Stroke(width = 2f * k)
        val drift = androidx.compose.ui.geometry.Offset(
            (kotlin.math.cos(phase) * 7f) * k,
            (kotlin.math.sin(phase) * 4.5f) * k
        )
        val path = androidx.compose.ui.graphics.Path().apply {
            addOval(androidx.compose.ui.geometry.Rect(c, clipRadius))
        }
        clipPath(path) {
            for (center in listOf(c, c + drift)) {
                var r = 3f * k
                while (r <= 90f * k) {
                    drawCircle(color = color, radius = r, center = center, style = ring)
                    r += 5.2f * k
                }
            }
        }
        drawCircle(
            color = color,
            radius = clipRadius,
            center = c,
            style = androidx.compose.ui.graphics.drawscope.Stroke(width = 4f * k)
        )
    }
}
