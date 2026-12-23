import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { appLog } from '@iptv/shared';
import { setupApp } from '../../test/utils';
import { ListTestScreen } from './ListTestScreen';

describe('ListTestScreen (issue #230)', () => {
  it('draws each version and leaves its summary in the Log', async () => {
    setupApp();
    const info = jest.spyOn(appLog, 'info');
    await render(<ListTestScreen />);
    expect(screen.getByTestId('list-test-grid-list')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('list-test-flat'));
    expect(screen.getByTestId('list-test-flat-list')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('list-test-centred'));
    await fireEvent.press(screen.getByTestId('list-test-box'));
    expect(screen.getByTestId('list-test-box-list')).toBeOnTheScreen();
    await act(async () => {});

    const lines = info.mock.calls.filter(([area]) => area === 'list-test').map(([, line]) => line);
    for (const version of ['grid', 'flat', 'centred']) expect(lines.join('\n')).toContain(`${version}: presses`);
  });
});
