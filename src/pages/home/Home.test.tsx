import { render, screen } from '@testing-library/react';
import { Home } from './Home';
import { Aide } from '../Aide';
import { DESIGNS, mockApi } from '../../test/http';

describe('Accueil', () => {
  it('montre la démo du compteur et les trois derniers designs', async () => {
    mockApi({ 'GET /api/gallery': { designs: DESIGNS } });
    render(<Home />);
    expect(await screen.findByText('Œuf bleu')).toBeInTheDocument();
    expect(screen.queryByText('Œuf noir')).toBeNull();
    expect(screen.getByTitle(/Démonstration du compteur/)).toHaveAttribute('src', '/overlay?demo=1');
    expect(screen.getAllByRole('link', { name: /Œuf/ })[0]).toHaveAttribute('href', '/galerie');
  });

  it('invite à proposer un design quand la galerie est vide ou absente', async () => {
    mockApi({ 'GET /api/gallery': { status: 500 } });
    render(<Home />);
    expect(await screen.findByText(/La galerie attend son premier design/)).toBeInTheDocument();
  });

  it('jauge : 26 salles en 5 paliers', () => {
    mockApi({ 'GET /api/gallery': { designs: [] } });
    render(<Home />);
    const gauge = screen.getByTestId('gauge');
    expect(gauge.querySelectorAll('i:not(.gap)')).toHaveLength(26);
    expect(gauge.querySelectorAll('i.gap')).toHaveLength(4);
    expect(gauge).toHaveTextContent('Salle 1, Pensées oniriques');
  });
});

it("Aide : l'adresse type de l'overlay", () => {
  render(<Aide />);
  expect(screen.getByText(/\/overlay\?k=…/)).toHaveTextContent(location.origin + '/overlay?k=');
  expect(screen.getByRole('link', { name: 'Aide' })).toHaveAttribute('aria-current', 'page');
});
