import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { LinkedText } from '../components/LinkedText';
import { linkifyText } from '../utils/linkify';

describe('Enlaces en la descripción del vídeo', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('detecta enlaces http, https y www sin alterar el texto original', () => {
    const description =
      'Web: https://example.com/guia?x=1.\n' +
      'También (www.youtube.com/@canal) y http://example.org/a_(b), fin.';

    const segments = linkifyText(description);

    expect(segments.map((segment) => segment.text).join('')).toBe(description);
    expect(segments.filter((segment) => segment.type === 'link')).toEqual([
      {
        type: 'link',
        text: 'https://example.com/guia?x=1',
        href: 'https://example.com/guia?x=1',
      },
      {
        type: 'link',
        text: 'www.youtube.com/@canal',
        href: 'https://www.youtube.com/@canal',
      },
      {
        type: 'link',
        text: 'http://example.org/a_(b)',
        href: 'http://example.org/a_(b)',
      },
    ]);
  });

  it('no convierte en enlace texto sin URL ni marcas de tiempo', () => {
    const description = 'Capítulos:\n00:00 Inicio\n12:34 Tema principal';

    expect(linkifyText(description)).toEqual([
      { type: 'text', text: description },
    ]);
  });

  it('pinta cada enlace como pulsable y abre su dirección', async () => {
    const openURL = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValue(undefined as never);

    const { getAllByTestId } = await render(
      <LinkedText
        text="Más info en www.example.com y https://example.org."
        linkColor="#ff0000"
      />
    );

    const links = getAllByTestId('description-link');
    expect(links).toHaveLength(2);
    expect(links[0].props.accessibilityRole).toBe('link');

    fireEvent.press(links[0]);
    expect(openURL).toHaveBeenCalledWith('https://www.example.com');

    fireEvent.press(links[1]);
    expect(openURL).toHaveBeenCalledWith('https://example.org');
  });
});
