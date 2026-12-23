import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { appLog, BackupFailure, backupMessage, exportUserData, importUserData, isEncryptedBackup, t } from '@iptv/shared';
import { useScreenHost } from './host';
import { Dialog } from './ui/Dialog';
import { DialogActions } from './ui/DialogActions';
import { ErrorText } from './ui/Feedback';
import { Field } from './ui/Field';
import { FocusButton } from './ui/FocusButton';
import { colors, fonts } from './ui/theme';

type Mode = 'backup' | 'restore' | 'both';

const TITLES: Record<Mode, () => string> = {
  backup: () => t('Back up data'),
  restore: () => t('Restore from backup'),
  both: () => t('Back up and restore'),
};

/**
 * Backing up to a file and restoring it (D-056), the same on every app (issue #237, DECISIONS.md#d-216). Only a file
 * from an older version of the app asks for a password (DECISIONS.md#d-263). `backup`: the account menu on TV and phone; `restore`: the sign-in page; `both`: the desktop's
 * account menu, which can also restore. The app says where the file goes and comes from (`ScreenHost.backup`). A TV
 * without a file picker offers syncing with a phone instead (DECISIONS.md#d-270).
 */
export function BackupDialog({ mode, onClose }: { mode: Mode; onClose(): void }) {
  const { backup } = useScreenHost();
  if (mode === 'both') {
    return (
      <Dialog title={TITLES.both()} onClose={onClose} testID="backup-dialog" width={480}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <BackupSection heading onClose={onClose} />
          <RestoreSection heading onClose={onClose} />
          <FocusButton label={t('Close')} variant="ghost" onPress={onClose} />
        </ScrollView>
      </Dialog>
    );
  }
  if (mode === 'restore') return <RestoreSection onClose={onClose} />;
  return backup.canPickFiles?.() === false ? <SyncInstead onClose={onClose} /> : <BackupSection onClose={onClose} />;
}

/**
 * One section as a whole dialog: its buttons are the dialog's own (`actions`), outside the scrolling content, which
 * cut off the focused one as it grew on the TV (DECISIONS.md#d-270).
 */
function Single({
  mode,
  onClose,
  actions,
  children,
}: {
  mode: 'backup' | 'restore';
  onClose(): void;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog title={TITLES[mode]()} onClose={onClose} testID="backup-dialog" width={420} actions={actions}>
      <ScrollView contentContainerStyle={styles.single} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </Dialog>
  );
}

function SyncInstead({ onClose }: { onClose(): void }) {
  const { backup } = useScreenHost();
  return (
    <Single
      mode="backup"
      onClose={onClose}
      actions={
        <DialogActions
          onSave={() => {
            onClose();
            backup.syncInstead?.();
          }}
          onCancel={onClose}
          saveLabel={t('Sync with another device')}
          saveFocused
          saveTestID="backup-sync"
        />
      }
    >
      <Text style={styles.text}>
        {t('This TV cannot save or open files. Sync with your phone instead, then back up on the phone: it gets the same data.')}
      </Text>
    </Single>
  );
}

function useFailure() {
  const { backup } = useScreenHost();
  return (error: unknown) => (error instanceof BackupFailure ? backupMessage(error.reason) : backup.failure(error));
}

const statusRole = Platform.OS === 'web' ? { role: 'status' as const } : {};

function BackupSection({ heading, onClose }: { heading?: boolean; onClose(): void }) {
  const { backup } = useScreenHost();
  const failure = useFailure();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      const started = Date.now();
      const text = await exportUserData(backup.storages);
      appLog.info('backup', `data read in ${Date.now() - started} ms, ${text.length} characters`);
      setDone(await backup.save(backup.fileName(), text));
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  };

  const actions = done ? (
    heading ? null : (
      <DialogActions onSave={onClose} saveLabel={t('Close')} saveFocused />
    )
  ) : (
    <DialogActions
      onSave={() => void save()}
      onCancel={heading ? undefined : onClose}
      saveLabel={busy ? t('Saving…') : t('Save backup file')}
      saveDisabled={busy}
      saveFocused
      saveTestID="backup-save"
    />
  );
  const content = done ? (
    <Text style={styles.text} {...statusRole}>
      {done}
    </Text>
  ) : (
    <>
      <Text style={styles.text}>{backup.contents()}</Text>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </>
  );

  if (!heading) {
    return (
      <Single mode="backup" onClose={onClose} actions={actions}>
        {content}
      </Single>
    );
  }
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {t('Back up')}
      </Text>
      {content}
      {actions}
    </View>
  );
}

function RestoreSection({ heading, onClose }: { heading?: boolean; onClose(): void }) {
  const { backup } = useScreenHost();
  const failure = useFailure();
  const [file, setFile] = useState<{ name: string; text: string; encrypted: boolean } | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (task: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await task();
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  };

  const pick = () =>
    run(async () => {
      const picked = await backup.pick();
      if (!picked) return;
      const text = await picked.text();
      setPassword('');
      setFile({ name: picked.name, text, encrypted: isEncryptedBackup(text) });
    });

  const restore = () =>
    run(async () => {
      if (!file) return;
      await importUserData(backup.storages, file.text, password);
      await backup.restored();
      onClose();
    });

  const content = (
    <>
      <Text style={styles.text}>{t('Replaces the sign-in and settings on this device with the ones in the file.')}</Text>
      <FocusButton
        label={file ? t('File: {name}', { name: file.name }) : t('Choose backup file')}
        variant="ghost"
        hasTVPreferredFocus={!heading}
        testID="restore-pick"
        onPress={() => void pick()}
      />
      {file?.encrypted ? (
        <Field label={t('Backup password')} value={password} onChange={setPassword} secure testID="restore-password" />
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </>
  );
  const actions = (
    <DialogActions
      onSave={() => void restore()}
      onCancel={heading ? undefined : onClose}
      saveLabel={busy ? t('Restoring…') : t('Restore backup')}
      saveDisabled={busy || !file || (file.encrypted && !password)}
      saveTestID="restore-submit"
    />
  );

  if (!heading) {
    return (
      <Single mode="restore" onClose={onClose} actions={actions}>
        {content}
      </Single>
    );
  }
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {t('Restore')}
      </Text>
      {content}
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 24 },
  // Room around a button that grows with the focus, which the scroll view would cut off.
  single: { gap: 12, padding: 8 },
  section: { gap: 12 },
  heading: { color: colors.strong, fontSize: fonts.body, fontWeight: '700' },
  text: { color: colors.text, fontSize: fonts.small },
});
