import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { appLog } from '@iptv/shared';
import { downloadsStore } from '../appContext';
import { setupApp } from '../../test/utils';
import { DownloadsScreen } from './DownloadsScreen';

// Issue #230 (DECISIONS.md#d-275): on TV, My Downloads is a FlatList that keeps the focus on its downloads.
describe('My Downloads on TV', () => {
  let isTV: jest.SpyInstance;
  beforeEach(() => {
    isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
    setupApp();
    downloadsStore.getState().addTestDownloads(40);
  });
  afterEach(async () => {
    isTV.mockRestore();
    await act(async () => downloadsStore.getState().removeAll());
  });

  it('draws only the downloads near the top in a list, not all of them', async () => {
    await render(<DownloadsScreen />);
    expect(screen.getByTestId('downloads-list')).toBeTruthy();
    expect(screen.getByText('Test Download 001')).toBeTruthy();
    expect(screen.queryByText('Test Download 040')).toBeNull();
  });

  it('keeps the focus in the list while there are downloads above or below, and notes a skipped one in the Log', async () => {
    const warn = jest.spyOn(appLog, 'warn');
    await render(<DownloadsScreen />);
    const guide = () => screen.getByTestId('downloads-screen');
    expect(guide().props.trapFocusUp).toBe(false);
    expect(guide().props.trapFocusDown).toBe(true);

    await act(async () => fireEvent(screen.getByTestId('download-delete-test-002'), 'focus'));
    expect(guide().props.trapFocusUp).toBe(true);
    expect(warn).not.toHaveBeenCalled();

    await act(async () => fireEvent(screen.getByTestId('download-delete-test-005'), 'focus'));
    expect(warn).toHaveBeenCalledWith('focus', 'downloads: jumped from 1 to 4');
    warn.mockRestore();
  });
});
