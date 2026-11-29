package com.nuvio.app

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.updateTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.nuvio.app.core.ui.MoireMark
import com.nuvio.app.core.ui.MoireWordmark
import com.nuvio.app.core.ui.NuvioTheme
import com.nuvio.app.core.ui.NuvioTokens
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.features.profiles.NuvioProfile
import com.nuvio.app.features.profiles.ProfileBackgroundBackdrop
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.moire_intro_loading
import org.jetbrains.compose.resources.stringResource

@Composable
internal fun LaunchScreen(
    profile: NuvioProfile?,
    backdropVisible: Boolean,
    showProfiles: Boolean,
    onLoadingShown: () -> Unit,
    modifier: Modifier = Modifier,
    profiles: @Composable () -> Unit,
) {
    val contentTransition = updateTransition(showProfiles, label = "launch_screen")
    val currentOnLoadingShown by rememberUpdatedState(onLoadingShown)
    LaunchedEffect(contentTransition.currentState, contentTransition.isRunning) {
        if (!contentTransition.currentState && !contentTransition.isRunning) {
            withFrameNanos { }
            currentOnLoadingShown()
        }
    }
    NuvioTheme {
        Box(modifier = modifier) {
            AnimatedVisibility(
                visible = backdropVisible,
                enter = fadeIn(tween(NuvioTokens.Motion.cinematicMillis)),
                exit = fadeOut(tween(NuvioTokens.Motion.slowMillis)),
                modifier = Modifier.fillMaxSize(),
            ) {
                ProfileBackgroundBackdrop(
                    profile = profile,
                    modifier = Modifier.fillMaxSize(),
                )
            }
            contentTransition.AnimatedContent(
                modifier = Modifier.fillMaxSize(),
                transitionSpec = {
                    fadeIn(tween(NuvioTokens.Motion.slowMillis))
                        .togetherWith(fadeOut(tween(NuvioTokens.Motion.fastMillis)))
                },
            ) { profilesVisible ->
                if (profilesVisible) {
                    profiles()
                } else {
                    LoadingContent()
                }
            }
        }
    }
}

@Composable
private fun LoadingContent() {
    // Intro Moire du concept : le cercle de moirage apparaît, puis les lettres de MOIRE
    // se déroulent une à une depuis le cercle, avec la trame moirée.
    val captionState = remember { MutableTransitionState(false).apply { targetState = true } }
    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                MoireMark(size = 92.dp, speed = 1.7f)
                Spacer(modifier = Modifier.width(18.dp))
                MoireWordmark(
                    fontSize = 46.sp,
                    unroll = true,
                    startDelayMillis = 650,
                )
            }
            Spacer(modifier = Modifier.height(MaterialTheme.nuvio.spacing.sectionGap))
            AnimatedVisibility(
                visibleState = captionState,
                enter = fadeIn(tween(durationMillis = 500, delayMillis = 3400)),
            ) {
                Text(
                    text = stringResource(Res.string.moire_intro_loading),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.nuvio.colors.textSecondary,
                )
            }
        }
    }
}
