package com.nuvio.app.features.settings

import com.nuvio.app.core.ui.AppTheme
import com.nuvio.app.core.ui.CustomThemeColors
import com.nuvio.app.core.ui.NativeTabBridge
import com.nuvio.app.core.ui.ThemeColors
import com.nuvio.app.core.ui.ThemeSelection
import com.nuvio.app.core.ui.CornerStyle
import com.nuvio.app.core.ui.isBaseTheme
import com.nuvio.app.core.ui.palette
import com.nuvio.app.features.membership.MemberAccessRepository
import com.nuvio.app.features.membership.availableAccentThemes
import com.nuvio.app.features.membership.availableAppThemes
import com.nuvio.app.features.membership.resolveAppTheme
import com.nuvio.app.features.membership.resolveCustomThemeColors
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

object ThemeSettingsRepository {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val _selectedThemePreference = MutableStateFlow<AppTheme?>(null)
    val selectedThemePreference: StateFlow<AppTheme?> = _selectedThemePreference.asStateFlow()
    private val _selectedTheme = MutableStateFlow(AppTheme.MOIRE)
    val selectedTheme: StateFlow<AppTheme> = _selectedTheme.asStateFlow()

    private val _accentPreference = MutableStateFlow<AppTheme?>(null)
    private val _selectedAccent = MutableStateFlow<AppTheme?>(null)
    /** Couleur d'accent choisie (null = couleur propre au thème). */
    val selectedAccent: StateFlow<AppTheme?> = _selectedAccent.asStateFlow()

    private val _cornerStyle = MutableStateFlow(CornerStyle.AUTO)
    /** Forme des angles : selon le thème, biseautés ou arrondis. */
    val cornerStyle: StateFlow<CornerStyle> = _cornerStyle.asStateFlow()

    private val _customThemePreference = MutableStateFlow(CustomThemeColors.Default)
    val customThemePreference: StateFlow<CustomThemeColors> = _customThemePreference.asStateFlow()
    private val _customThemeColors = MutableStateFlow(CustomThemeColors.solid(CustomThemeColors.Default.second))
    val customThemeColors: StateFlow<CustomThemeColors> = _customThemeColors.asStateFlow()

    private val _amoledEnabled = MutableStateFlow(false)
    val amoledEnabled: StateFlow<Boolean> = _amoledEnabled.asStateFlow()

    private val _liquidGlassNativeTabBarEnabled = MutableStateFlow(false)
    val liquidGlassNativeTabBarEnabled: StateFlow<Boolean> = _liquidGlassNativeTabBarEnabled.asStateFlow()

    private val _selectedAppLanguage = MutableStateFlow(AppLanguage.DEVICE)
    val selectedAppLanguage: StateFlow<AppLanguage> = _selectedAppLanguage.asStateFlow()

    private val _navBarStyle = MutableStateFlow(NavBarStyle.ADAPTIVE)
    val navBarStyle: StateFlow<NavBarStyle> = _navBarStyle.asStateFlow()

    private val _navPosition = MutableStateFlow(NavPosition.BOTTOM)
    /** Position du menu (enregistrée avec le style : « style@position »). */
    val navPosition: StateFlow<NavPosition> = _navPosition.asStateFlow()

    private val _navLabels = MutableStateFlow(false)
    /** Affiche le nom des onglets sous les icônes (enregistré avec le style : « style@position@labels »). */
    val navLabels: StateFlow<Boolean> = _navLabels.asStateFlow()

    private val _navBarGlowEnabled = MutableStateFlow(true)
    val navBarGlowEnabled: StateFlow<Boolean> = _navBarGlowEnabled.asStateFlow()

    private var hasLoaded = false
    private var observesMembership = false

    fun ensureLoaded() {
        observeMembership()
        if (hasLoaded) return
        loadFromDisk()
    }

    fun onProfileChanged() {
        loadFromDisk()
    }

    fun clearLocalState() {
        hasLoaded = false
        _selectedThemePreference.value = null
        _selectedTheme.value = AppTheme.MOIRE
        _accentPreference.value = null
        _selectedAccent.value = null
        _cornerStyle.value = CornerStyle.AUTO
        _customThemePreference.value = CustomThemeColors.Default
        _customThemeColors.value = CustomThemeColors.solid(CustomThemeColors.Default.second)
        _amoledEnabled.value = false
        _liquidGlassNativeTabBarEnabled.value = false
        NativeTabBridge.publishAccentColor(ThemeColors.Moire.nativeAccentHex)
        NativeTabBridge.publishLiquidGlassEnabled(false)
        _selectedAppLanguage.value = AppLanguage.DEVICE
        _navBarGlowEnabled.value = true
        _navBarStyle.value = NavBarStyle.ADAPTIVE
        _navPosition.value = NavPosition.BOTTOM
        _navLabels.value = false
    }

    private fun loadFromDisk() {
        hasLoaded = true
        val stored = ThemeSelection.decode(ThemeSettingsStorage.loadSelectedTheme())
        _selectedThemePreference.value = stored?.base
        _accentPreference.value = stored?.accent
        _cornerStyle.value = stored?.corners ?: CornerStyle.AUTO
        _customThemePreference.value = CustomThemeColors.decode(ThemeSettingsStorage.loadCustomThemeColors())
        applyEffectiveTheme()
        _amoledEnabled.value = ThemeSettingsStorage.loadAmoledEnabled() ?: false
        val liquidGlassEnabled = ThemeSettingsStorage.loadLiquidGlassNativeTabBarEnabled() ?: false
        _liquidGlassNativeTabBarEnabled.value = liquidGlassEnabled
        NativeTabBridge.publishLiquidGlassEnabled(liquidGlassEnabled)
        val appLanguage = AppLanguage.fromCode(ThemeSettingsStorage.loadSelectedAppLanguage())
        ThemeSettingsStorage.applySelectedAppLanguage(appLanguage.code)
        _selectedAppLanguage.value = appLanguage
        _navBarGlowEnabled.value = ThemeSettingsStorage.loadNavBarGlowEnabled() ?: true
        val storedNav = ThemeSettingsStorage.loadNavBarStyle()
        val navParts = storedNav?.split('@').orEmpty()
        _navBarStyle.value = NavBarStyle.fromKey(navParts.getOrNull(0))
        _navPosition.value = NavPosition.fromKey(navParts.getOrNull(1))
        _navLabels.value = navParts.getOrNull(2) == NAV_LABELS_KEY
    }

    fun setTheme(theme: AppTheme) {
        ensureLoaded()
        val access = MemberAccessRepository.access.value
        if (theme !in availableAppThemes(access.entitlements)) return
        if (!theme.isBaseTheme) {
            // Ancien choix de couleur Nuvio : devient la couleur d'accent du thème actuel.
            setAccent(theme)
            return
        }
        if (_selectedThemePreference.value == theme) return
        _selectedThemePreference.value = theme
        saveSelection()
        applyEffectiveTheme()
    }

    /** Choisit la couleur d'accent ; null revient à la couleur du thème. */
    fun setAccent(accent: AppTheme?) {
        ensureLoaded()
        val access = MemberAccessRepository.access.value
        if (accent != null && accent !in availableAccentThemes(access.entitlements)) return
        if (_accentPreference.value == accent) return
        _accentPreference.value = accent
        saveSelection()
        applyEffectiveTheme()
    }

    fun setCustomTheme(colors: CustomThemeColors) {
        ensureLoaded()
        val access = MemberAccessRepository.access.value
        val selectedColors = resolveCustomThemeColors(colors, access.tier)
        ThemeSettingsStorage.saveCustomThemeColors(selectedColors.encode())
        _customThemePreference.value = selectedColors
        _accentPreference.value = AppTheme.CUSTOM
        saveSelection()
        applyEffectiveTheme()
    }

    fun setCornerStyle(style: CornerStyle) {
        ensureLoaded()
        if (_cornerStyle.value == style) return
        _cornerStyle.value = style
        saveSelection()
    }

    private fun saveSelection() {
        val selection = ThemeSelection(
            base = _selectedThemePreference.value ?: _selectedTheme.value,
            accent = _accentPreference.value,
            corners = _cornerStyle.value,
        )
        ThemeSettingsStorage.saveSelectedTheme(selection.encode())
    }

    fun setAmoled(enabled: Boolean) {
        ensureLoaded()
        if (_amoledEnabled.value == enabled) return
        _amoledEnabled.value = enabled
        ThemeSettingsStorage.saveAmoledEnabled(enabled)
    }

    fun setLiquidGlassNativeTabBar(enabled: Boolean) {
        ensureLoaded()
        if (_liquidGlassNativeTabBarEnabled.value == enabled) return
        _liquidGlassNativeTabBarEnabled.value = enabled
        ThemeSettingsStorage.saveLiquidGlassNativeTabBarEnabled(enabled)
        NativeTabBridge.publishLiquidGlassEnabled(enabled)
    }

    fun setAppLanguage(language: AppLanguage) {
        ensureLoaded()
        if (_selectedAppLanguage.value == language) return
        ThemeSettingsStorage.saveSelectedAppLanguage(language.code)
        ThemeSettingsStorage.applySelectedAppLanguage(language.code)
        _selectedAppLanguage.value = language
    }

    fun setNavBarStyle(style: NavBarStyle) {
        ensureLoaded()
        if (_navBarStyle.value == style) return
        _navBarStyle.value = style
        saveNavBar()
    }

    fun setNavPosition(position: NavPosition) {
        ensureLoaded()
        if (_navPosition.value == position) return
        _navPosition.value = position
        saveNavBar()
    }

    fun setNavLabels(enabled: Boolean) {
        ensureLoaded()
        if (_navLabels.value == enabled) return
        _navLabels.value = enabled
        saveNavBar()
    }

    private fun saveNavBar() {
        val style = _navBarStyle.value.key
        val position = _navPosition.value
        val encoded = when {
            _navLabels.value -> "$style@${position.key}@$NAV_LABELS_KEY"
            position == NavPosition.BOTTOM -> style
            else -> "$style@${position.key}"
        }
        ThemeSettingsStorage.saveNavBarStyle(encoded)
    }

    fun setNavBarGlowEnabled(enabled: Boolean) {
        ensureLoaded()
        if (_navBarGlowEnabled.value == enabled) return
        _navBarGlowEnabled.value = enabled
        ThemeSettingsStorage.saveNavBarGlowEnabled(enabled)
    }

    private fun observeMembership() {
        if (observesMembership) return
        observesMembership = true
        MemberAccessRepository.ensureStarted()
        scope.launch {
            MemberAccessRepository.access.collect {
                if (hasLoaded) applyEffectiveTheme()
            }
        }
    }

    private fun applyEffectiveTheme() {
        val access = MemberAccessRepository.access.value
        val effective = resolveAppTheme(
            selectedTheme = _selectedThemePreference.value,
            entitlements = access.entitlements,
        ).takeIf { it.isBaseTheme } ?: AppTheme.MOIRE
        val accent = _accentPreference.value?.takeIf { it in availableAccentThemes(access.entitlements) }
        _customThemeColors.value = resolveCustomThemeColors(_customThemePreference.value, access.tier)
        _selectedTheme.value = effective
        _selectedAccent.value = accent
        NativeTabBridge.publishAccentColor(
            ThemeSelection(effective, accent).palette(_customThemeColors.value).nativeAccentHex,
        )
    }
}

private const val NAV_LABELS_KEY = "labels"
