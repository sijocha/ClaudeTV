package com.nuvio.app.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.hazeEffect
import org.jetbrains.compose.resources.painterResource

private val NetflixInactive = Color(0xFF8C8C8C)
private val NetflixBarColor = Color(0xFF0B0B0B)

/**
 * Barre du bas du thème MoireFlix, à la manière de Netflix : pleine largeur, fond noir
 * légèrement translucide, icône au-dessus d'un petit libellé ; l'onglet actif est blanc,
 * les autres gris, avec un trait rouge au-dessus de l'onglet actif.
 */
@Composable
internal fun NetflixNavigationBar(
    items: List<FloatingNavigationItem>,
    modifier: Modifier = Modifier,
    hazeState: HazeState? = null,
) {
    val bottomInset = nuvioBottomNavigationBarInsets().asPaddingValues().calculateBottomPadding()
    Column(
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (hazeState != null) {
                    Modifier.hazeEffect(state = hazeState) { blurRadius = 24.dp }
                } else {
                    Modifier
                },
            )
            .background(NetflixBarColor.copy(alpha = if (hazeState != null) 0.80f else 0.96f)),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(0.5.dp)
                .background(Color.White.copy(alpha = 0.08f)),
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = bottomInset),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.Top,
        ) {
            items.forEach { item ->
                NetflixNavigationTab(item = item, modifier = Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun NetflixNavigationTab(
    item: FloatingNavigationItem,
    modifier: Modifier = Modifier,
) {
    val tint = if (item.selected) Color.White else NetflixInactive
    Column(
        modifier = modifier
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = item.onClick,
            ),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier
                .width(28.dp)
                .height(2.dp)
                .background(
                    color = if (item.selected) Color(0xFFE50914) else Color.Transparent,
                    shape = RoundedCornerShape(bottomStart = 2.dp, bottomEnd = 2.dp),
                ),
        )
        Spacer(Modifier.height(7.dp))
        Box(modifier = Modifier.size(26.dp), contentAlignment = Alignment.Center) {
            val custom = item.content
            when {
                custom != null -> custom(item.onClick)
                item.icon != null -> Icon(item.icon, contentDescription = item.label, tint = tint, modifier = Modifier.size(24.dp))
                item.drawable != null -> Icon(
                    painter = painterResource(item.drawable),
                    contentDescription = item.label,
                    tint = tint,
                    modifier = Modifier.size(24.dp),
                )
            }
        }
        Spacer(Modifier.height(3.dp))
        Text(
            text = item.label,
            color = tint,
            fontSize = 10.sp,
            fontWeight = if (item.selected) FontWeight.SemiBold else FontWeight.Normal,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.height(8.dp))
    }
}
