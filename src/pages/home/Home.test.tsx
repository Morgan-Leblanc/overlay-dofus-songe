import { render, screen, within } from '@testing-library/react';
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

describe('Bibliothèque (accueil)', () => {
  it('une fiche par overlay, avec sa démo et sa page', async () => {
    const { Library } = await import('../Library');
    render(<Library />);
    expect(screen.getByRole('link', { name: 'Overlays' })).toHaveAttribute('aria-current', 'page');
    const songes = screen.getByTestId('overlay-songes'), forge = screen.getByTestId('overlay-forge');
    expect(songes.querySelector('iframe')).toHaveAttribute('src', '/overlay?demo=1');
    expect(forge.querySelector('iframe')).toHaveAttribute('src', '/forge?demo=1');
    expect(within(screen.getByRole('navigation', { name: 'Principale' })).getByRole('link', { name: 'Forgemagie' })).toHaveAttribute('href', '/forgemagie');
    expect(within(songes).getByRole('link', { name: 'Ouvrir' })).toHaveAttribute('href', '/songes');
    expect(within(songes).getByRole('link', { name: 'Mon overlay' })).toHaveAttribute('href', '/reglages');
    expect(within(forge).getByRole('link', { name: 'Ouvrir' })).toHaveAttribute('href', '/forgemagie');
    expect(within(forge).getByRole('link', { name: 'Mon overlay' })).toHaveAttribute('href', '/reglages?o=forge');
    const farm = screen.getByTestId('overlay-farm'), masque = screen.getByTestId('overlay-masque');
    expect(farm.querySelector('iframe')).toHaveAttribute('src', '/farm?demo=1');
    expect(within(farm).getByRole('link', { name: 'Mon overlay' })).toHaveAttribute('href', '/reglages?o=farm');
    expect(masque.querySelector('iframe')).toBeNull();
    expect(within(masque).getByRole('link', { name: 'Ouvrir' })).toHaveAttribute('href', '/masque-chat');
    expect(within(masque).queryByRole('link', { name: 'Mon overlay' })).toBeNull();
    expect(screen.queryByTestId('overlay-multi')).toBeNull();
  });

  it('les pages du compteur des Songes ont leur sous-menu', () => {
    mockApi({ 'GET /api/gallery': { designs: [] } });
    render(<Home />);
    const sub = screen.getByRole('navigation', { name: 'Songes Infinis' });
    expect(sub).toHaveTextContent('PrésentationMon overlayGalerie des designs');
  });
});
