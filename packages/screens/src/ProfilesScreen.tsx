import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { avatarPictureName, fluid, type ProfileDto, t } from '@iptv/shared';
import { useScreenHost } from './host';
import { KidsCategories } from './KidsCategories';
import { LanguageSettings } from './LanguageSettings';
import { usePinGate } from './PinPad';
import { DialogClose } from './ui/Dialog';
import { DialogActions } from './ui/DialogActions';
import { ErrorText, errorText } from './ui/Feedback';
import { Field } from './ui/Field';
import { focus } from './ui/focus';
import { FocusButton } from './ui/FocusButton';
import { FocusRow } from './ui/FocusRow';
import { Icon } from './ui/Icon';
import { PictureArt } from './ui/PictureArt';
import { ProfileAvatar } from './ui/ProfileAvatar';
import { colors, fonts, radius } from './ui/theme';

/**
 * "Who's watching?" (DECISIONS.md#d-200): pick a profile; Manage Profiles edits, adds or deletes them. One screen for TV,
 * phone and desktop. With a parental PIN, regular profiles and managing ask for it (D-054).
 */
export function ProfilesScreen() {
  const { hooks, profiles: host } = useScreenHost();
  const { gate, dialog } = usePinGate();
  const { profiles, managing, editing, canAdd, select, add, toggleManaging, closeEditor } = hooks.useProfilePicker(gate);
  const { width, height } = useWindowDimensions();
  const tile = fluid(width, 90, 10, 150);

  return (
    // Desktop: as tall as the window, so the tiles sit in its middle.
    <ScrollView style={[styles.screen, Platform.OS === 'web' && { height }]} contentContainerStyle={styles.center}>
      <Text accessibilityRole="header" style={[styles.heading, { fontSize: fluid(width, 29, 4, 54) }]}>
        {managing ? t('Manage Profiles') : t("Who's watching?")}
      </Text>
      <FocusRow style={[styles.grid, { gap: fluid(width, 12, 2, 28) }]}>
        {profiles.map((profile, index) => (
          <ProfileTile
            key={profile.id}
            name={profile.name}
            size={tile}
            profile={profile}
            isKids={profile.isKids}
            editing={managing}
            hasTVPreferredFocus={index === 0}
            onPress={() => select(profile)}
          />
        ))}
        {canAdd ? <ProfileTile name={t('Add Profile')} size={tile} onPress={add} /> : null}
      </FocusRow>
      <FocusRow style={styles.actions}>
        <FocusButton
          label={managing ? t('Done') : t('Manage Profiles')}
          variant="ghost"
          onPress={toggleManaging}
          testID="profiles-manage"
        />
        <FocusButton label={t('Sign out')} variant="ghost" onPress={host.signOut} testID="profiles-sign-out" />
      </FocusRow>
      {editing ? <ProfileEditor profile={editing === 'new' ? null : editing} onClose={closeEditor} /> : null}
      {dialog}
    </ScrollView>
  );
}

function ProfileTile({
  name,
  size,
  profile,
  isKids,
  editing,
  hasTVPreferredFocus,
  onPress,
}: {
  name: string;
  size: number;
  profile?: ProfileDto;
  isKids?: boolean;
  editing?: boolean;
  hasTVPreferredFocus?: boolean;
  onPress(): void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      testID="profile-tile"
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setFocused(true)}
      onHoverOut={() => setFocused(false)}
      style={[styles.tile, { width: size }]}
    >
      {profile ? (
        <ProfileAvatar profile={profile} size={size} border={AVATAR_BORDER} style={[styles.avatar, focused && styles.avatarFocused]} />
      ) : (
        <View style={[styles.avatar, styles.avatarAdd, { width: size, height: size }, focused && styles.avatarFocused]}>
          <Icon name="plus" size={48} color={colors.muted} />
        </View>
      )}
      {/* Manage Profiles: a pencil over the avatar. */}
      {editing ? (
        <View style={[styles.editing, { width: size, height: size }]} pointerEvents="none">
          <Icon name="pencil" size={40} />
        </View>
      ) : null}
      <Text style={[styles.name, focused && styles.nameFocused]}>{name}</Text>
      {isKids ? <Text style={styles.kids}>{t('Kids')}</Text> : null}
    </Pressable>
  );
}

/** Name, colour, picture, Kids profile; Save or Delete. */
function ProfileEditor({ profile, onClose }: { profile: ProfileDto | null; onClose(): void }) {
  const { hooks } = useScreenHost();
  const {
    busy,
    error,
    name,
    setName,
    isKids,
    setIsKids,
    color,
    setColor,
    colors: avatarColors,
    picture,
    setPicture,
    pictures,
    save,
    remove,
    close,
  } = hooks.useProfileEditor(profile, onClose);
  const [categories, setCategories] = useState(false);
  const [languages, setLanguages] = useState(false);
  // Desktop: Escape closes it, like the app's other dialogs (TV and phone close it with Back). Not while a dialog
  // opened from it is on top: that one closes first.
  const nested = categories || languages;
  useEffect(() => {
    if (Platform.OS !== 'web' || nested) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    // Capture: the name field keeps its key presses to itself.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [close, nested]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <ScrollView style={styles.scrim} contentContainerStyle={styles.scrimContent}>
        <View style={styles.editor} role="dialog" accessibilityLabel={profile ? t('Edit profile') : t('Add profile')}>
          <View style={styles.editorHeader}>
            <Text accessibilityRole="header" style={styles.editorTitle}>
              {profile ? t('Edit Profile') : t('Add Profile')}
            </Text>
            <DialogClose onClose={close} />
          </View>
          <Field
            label={t('Name')}
            value={name}
            onChange={setName}
            testID="profile-name"
            maxLength={50}
            autoFocus
            onSubmit={() => {
              if (!busy && name.trim()) void save();
            }}
          />
          <Text style={styles.label}>{t('Colour')}</Text>
          <FocusRow style={styles.swatches}>
            {avatarColors.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityLabel={t('Colour {option}', { option })}
                aria-checked={option === color}
                onPress={() => setColor(option)}
                style={[styles.swatch, { backgroundColor: option }, option === color && styles.swatchSelected]}
              />
            ))}
          </FocusRow>
          {/* Kid-friendly pictures (DECISIONS.md#d-254); "No picture" keeps the colour and initial. */}
          <Text style={styles.label}>{t('Picture')}</Text>
          <FocusRow style={[styles.swatches, styles.pictures]}>
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={t('No picture')}
              aria-checked={picture === null}
              testID="profile-picture-none"
              onPress={() => setPicture(null)}
              style={[styles.swatch, styles.noPicture, { backgroundColor: color }, picture === null && styles.swatchSelected]}
            >
              <Text style={styles.noPictureText}>{(name.trim() || '?').charAt(0).toUpperCase()}</Text>
            </Pressable>
            {pictures.map((option) => (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityLabel={avatarPictureName(option)}
                aria-checked={option.id === picture}
                testID={`profile-picture-${option.id}`}
                onPress={() => setPicture(option.id)}
                style={[styles.swatch, styles.picture, option.id === picture && styles.swatchSelected]}
              >
                <PictureArt picture={option} size={PICTURE - 6} />
              </Pressable>
            ))}
          </FocusRow>
          <Pressable
            accessibilityRole="checkbox"
            aria-checked={isKids}
            accessibilityLabel={t('Kids profile')}
            onPress={() => setIsKids(!isKids)}
            style={styles.checkbox}
          >
            <View style={[styles.box, isKids && styles.boxChecked]}>{isKids ? <Icon name="check" size={16} color="#000" /> : null}</View>
            <Text style={styles.checkLabel}>{t('Kids profile')}</Text>
          </Pressable>
          {/* Parents pick what a saved Kids profile may see (D-053); new profiles can do so after the first save. */}
          {isKids && profile ? (
            <FocusButton
              label={t('Choose categories')}
              icon="pencil"
              variant="ghost"
              onPress={() => setCategories(true)}
              testID="profile-categories"
            />
          ) : null}
          {/* Also here, so parents can set a Kids profile's languages: its own menu has no settings. */}
          {profile ? (
            <FocusButton
              label={t('Content language filter')}
              icon="subtitles"
              variant="ghost"
              onPress={() => setLanguages(true)}
              testID="profile-languages"
            />
          ) : null}
          {error ? <ErrorText>{errorText(error)}</ErrorText> : null}
          <DialogActions onSave={() => void save()} onCancel={close} saveDisabled={busy || !name.trim()} saveTestID="profile-save">
            {profile ? (
              <FocusButton label={t('Delete Profile')} icon="trash" variant="ghost" disabled={busy} onPress={() => void remove()} />
            ) : null}
          </DialogActions>
        </View>
      </ScrollView>
      {languages && profile ? (
        <LanguageSettings profile={{ id: profile.id, name: name.trim() || profile.name }} onClose={() => setLanguages(false)} />
      ) : null}
      {categories && profile ? (
        <KidsCategories profileId={profile.id} name={name.trim() || profile.name} onClose={() => setCategories(false)} />
      ) : null}
    </Modal>
  );
}

const AVATAR_BORDER = 3;
/** Colour and picture choices in the editor; the nine pictures fit in one row of the 420 px dialog. */
const SWATCH = 36;
const PICTURE = 34;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 24, paddingHorizontal: 16 },
  heading: { color: colors.strong, fontWeight: '500', marginBottom: 32, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginBottom: 40 },
  tile: { alignItems: 'center', gap: 10 },
  avatar: { borderRadius: radius, borderWidth: AVATAR_BORDER, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  avatarAdd: { borderColor: colors.muted, backgroundColor: 'transparent' },
  avatarFocused: { borderColor: focus.ring, ...focus.glow },
  editing: {
    position: 'absolute',
    top: 0,
    borderRadius: radius,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { color: colors.muted, fontSize: fonts.body },
  nameFocused: { color: colors.strong },
  kids: { color: colors.warning, fontSize: fonts.tiny },
  actions: { flexDirection: 'row', gap: 16 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)' },
  scrimContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  editor: { width: 420, maxWidth: '100%', padding: 32, gap: 16, borderRadius: 8, backgroundColor: colors.surface },
  editorHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  editorTitle: { flex: 1, color: colors.strong, fontSize: 24, fontWeight: '700' },
  label: { color: colors.muted, fontSize: 14 },
  swatches: { flexDirection: 'row', gap: 8, marginTop: -8 },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: 4, borderWidth: 3, borderColor: 'transparent' },
  pictures: { flexWrap: 'wrap', gap: 5 },
  picture: { width: PICTURE, height: PICTURE, overflow: 'hidden' },
  noPicture: { width: PICTURE, height: PICTURE, alignItems: 'center', justifyContent: 'center' },
  noPictureText: { color: colors.strong, fontWeight: '700', fontSize: fonts.body },
  swatchSelected: { borderColor: colors.strong },
  checkbox: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  box: {
    width: 20,
    height: 20,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: colors.strong, borderColor: colors.strong },
  checkLabel: { color: colors.text, fontSize: fonts.body },
});
