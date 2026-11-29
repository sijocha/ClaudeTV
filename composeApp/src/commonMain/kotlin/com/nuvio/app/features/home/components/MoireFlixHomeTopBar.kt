package com.nuvio.app.features.home.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nuvio.app.core.ui.MoireMark
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.home_filter_movies
import nuvio.composeapp.generated.resources.home_filter_series
import org.jetbrains.compose.resources.stringResource

/** Types proposés par la barre du haut de MoireFlix. */
internal const val HOME_TYPE_SERIES = "series"
internal const val HOME_TYPE_MOVIES = "movie"

/**
 * Barre du haut de l'accueil MoireFlix, à la manière de Netflix : le logo, puis les
 * filtres « Séries » et « Films ». Un filtre actif reste seul affiché avec une croix
 * pour revenir à tout l'accueil.
 */
@Composable
internal fun MoireFlixHomeTopBar(
    selectedType: String?,
    onTypeSelected: (String?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val statusTop = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(
                Brush.verticalGradient(
                    listOf(Color.Black.copy(alpha = 0.72f), Color.Black.copy(alpha = 0.32f), Color.Transparent),
                ),
            )
            .padding(top = statusTop + 6.dp, bottom = 14.dp, start = 16.dp, end = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        MoireMark(size = 30.dp, color = Color(0xFFE50914), animated = false)
        Spacer(Modifier.width(6.dp))
        if (selectedType != null) {
            FilterPill(
                label = null,
                selected = false,
                onClick = { onTypeSelected(null) },
                showClose = true,
            )
        }
        listOf(HOME_TYPE_SERIES to Res.string.home_filter_series, HOME_TYPE_MOVIES to Res.string.home_filter_movies)
            .filter { (type, _) -> selectedType == null || selectedType == type }
            .forEach { (type, label) ->
                FilterPill(
                    label = stringResource(label),
                    selected = selectedType == type,
                    onClick = { onTypeSelected(if (selectedType == type) null else type) },
                )
            }
    }
}

@Composable
private fun FilterPill(
    label: String?,
    selected: Boolean,
    onClick: () -> Unit,
    showClose: Boolean = false,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(50),
        color = if (selected) Color.White.copy(alpha = 0.22f) else Color.Transparent,
        contentColor = Color.White,
        border = BorderStroke(1.dp, Color.White.copy(alpha = if (selected) 0.0f else 0.55f)),
    ) {
        if (showClose) {
            Icon(
                imageVector = Icons.Rounded.Close,
                contentDescription = null,
                modifier = Modifier.padding(6.dp).size(18.dp),
            )
        } else {
            Text(
                text = label.orEmpty(),
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                fontSize = 14.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            )
        }
    }
}
