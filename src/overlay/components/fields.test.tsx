import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dropdown, NumberField, TextField } from './fields';

describe('Dropdown', () => {
  function Two() {
    const [open, setOpen] = useState<string | null>(null);
    const [a, setA] = useState('x');
    const props = (id: string) => ({ id, open: open === id, onOpenChange: (o: boolean) => setOpen(o ? id : null) });
    return (
      <>
        <label htmlFor="a">Liste A</label>
        <Dropdown {...props('a')} value={a} onChange={setA} options={[{ value: 'x', label: 'Ixe' }, { value: 'y', label: 'Igrec' }]} />
        <label htmlFor="b">Liste B</label>
        <Dropdown {...props('b')} value="" onChange={() => {}} options={[{ value: '', label: 'Rien' }]} />
      </>
    );
  }

  it('affiche la valeur choisie et la change au clic', async () => {
    render(<Two />);
    const a = screen.getByLabelText('Liste A');
    expect(a).toHaveTextContent('Ixe');
    await userEvent.click(a);
    expect(a).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('option', { name: 'Igrec' }));
    expect(a).toHaveTextContent('Igrec');
    expect(a).toHaveAttribute('aria-expanded', 'false');
  });

  it("n'ouvre qu'un menu à la fois", async () => {
    render(<Two />);
    await userEvent.click(screen.getByLabelText('Liste A'));
    await userEvent.click(screen.getByLabelText('Liste B'));
    expect(screen.getByLabelText('Liste A')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByLabelText('Liste B')).toHaveAttribute('aria-expanded', 'true');
  });

  it('marque l’option en cours', async () => {
    render(<Two />);
    expect(screen.getByRole('option', { name: 'Ixe', hidden: true })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('NumberField', () => {
  function Field({ onCommit }: { onCommit?: () => void }) {
    const [v, setV] = useState(5);
    return <><NumberField aria-label="n" value={v} onChange={setV} onCommit={onCommit} /><output>{v}</output></>;
  }

  it('applique chaque nombre tapé', async () => {
    render(<Field />);
    const input = screen.getByLabelText('n');
    await userEvent.clear(input);
    await userEvent.type(input, '12');
    expect(screen.getByRole('status')).toHaveTextContent('12');
  });

  it('laisse le champ vide pendant la saisie sans changer la valeur', async () => {
    render(<Field />);
    const input = screen.getByLabelText('n');
    await userEvent.clear(input);
    expect(input).toHaveValue(null);
    expect(screen.getByRole('status')).toHaveTextContent('5');
    await userEvent.tab();
    expect(input).toHaveValue(5);
  });

  it('ne descend jamais sous 0', async () => {
    render(<Field />);
    const input = screen.getByLabelText('n');
    await userEvent.clear(input);
    await userEvent.type(input, '-3');
    expect(screen.getByRole('status')).toHaveTextContent('0');
  });

  it('valide seulement si la valeur a changé', async () => {
    const onCommit = vi.fn();
    render(<Field onCommit={onCommit} />);
    const input = screen.getByLabelText('n');
    await userEvent.click(input);
    await userEvent.tab();
    expect(onCommit).not.toHaveBeenCalled();
    await userEvent.type(input, '1');
    await userEvent.tab();
    expect(onCommit).toHaveBeenCalledTimes(1);
  });
});

it('TextField valide en quittant le champ modifié', async () => {
  const onCommit = vi.fn();
  function T() { const [v, setV] = useState(''); return <TextField aria-label="t" value={v} onChange={setV} onCommit={onCommit} />; }
  render(<T />);
  await userEvent.type(screen.getByLabelText('t'), 'abc');
  expect(onCommit).not.toHaveBeenCalled();
  await userEvent.tab();
  expect(onCommit).toHaveBeenCalledTimes(1);
});
