package com.nuvio.app.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.jetbrains.compose.resources.painterResource

/** Largeur réservée au menu latéral : l'interface est décalée d'autant. */
val SideNavigationRailWidth: Dp = 72.dp

/**
 * Menu sur le côté gauche (option « Position du menu : à gauche »), comme dans le concept.
 * Les couleurs suivent le thème ; l'onglet actif porte un trait d'accent sur le bord.
 */
@Composable
internal fun SideNavigationRail(
    items: List<FloatingNavigationItem>,
    modifier: Modifier = Modifier,
) {
    val tokens = MaterialTheme.nuvio
    val netflix = Skin.style == SkinStyle.MOIREFLIX
    val background = if (netflix) Color(0xFF0B0B0B) else tokens.colors.surface
    val active = if (netflix) Color.White else tokens.colors.textPrimary
    val inactive = if (netflix) Color(0xFF8C8C8C) else tokens.colors.textMuted
    val indicator = if (netflix) Color(0xFFE50914) else tokens.colors.accent
    val statusTop = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    val bottomInset = nuvioBottomNavigationBarInsets().asPaddingValues().calculateBottomPadding()
    Row(modifier = modifier.fillMaxHeight()) {
        Column(
            modifier = Modifier
                .fillMaxHeight()
                .width(SideNavigationRailWidth - 1.dp)
                .background(background)
                .padding(top = statusTop + 12.dp, bottom = bottomInset + 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            items.forEach { item ->
                val tint = if (item.selected) active else inactive
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = item.onClick,
                        ),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .width(3.dp)
                            .height(28.dp)
                            .background(
                                color = if (item.selected) indicator else Color.Transparent,
                                shape = RoundedCornerShape(topEnd = 2.dp, bottomEnd = 2.dp),
                            ),
                    )
                    Column(
                        modifier = Modifier.weight(1f).padding(vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Box(modifier = Modifier.size(28.dp), contentAlignment = Alignment.Center) {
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
                    }
                }
            }
        }
        Box(
            modifier = Modifier
                .fillMaxHeight()
                .width(1.dp)
                .background(if (netflix) Color.White.copy(alpha = 0.06f) else tokens.colors.borderSubtle),
        )
    }
}
