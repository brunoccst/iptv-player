import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Gradient } from './Gradient';

// A percent size on the Svg leaves out its parent's padding (the top bar has some), so a plain View does the filling.
it('fills its parent with a View, the shade inside it', async () => {
  const screen = await render(<Gradient stops={[{ offset: 0, color: '#000' }]} />);
  const root = screen.toJSON() as unknown as { type: string; props: { style: object } };
  expect(root.type).toBe('View');
  expect(StyleSheet.flatten(root.props.style)).toMatchObject(StyleSheet.absoluteFill);
});
