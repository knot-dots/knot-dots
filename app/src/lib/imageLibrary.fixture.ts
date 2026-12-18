// A small package directory for tests, in the German format that werkzeug/paket.js of the
// repository knotdots-bildbibliothek writes. Fields the application does not read stay in, as a
// package carries them.
export const directoryFixture = {
	version: '2026.12.1',
	lizenz: {
		name: 'CC BY 4.0',
		adresse: 'https://creativecommons.org/licenses/by/4.0/',
		urheber: 'knot dots UG',
		nennung: 'knot dots UG, CC BY 4.0'
	},
	pfad: '{bilderset}/{motiv}/{format}.svg',
	standard: { bilderset: 'minimal', farbgruppe: 'pastellkreide', bewegung: false },
	formate: {
		icon: { breite: 24, hoehe: 24, bewegung: false },
		quadrat: { breite: 240, hoehe: 240, bewegung: true }
	},
	bildersets: [
		{ id: 'minimal', name: 'Minimal', farbgruppe: 'pastellkreide', formate: ['icon', 'quadrat'] },
		{
			id: 'scherenschnitt',
			name: 'Scherenschnitt',
			farbgruppe: 'pastellkreide',
			eigene_miniatur: true,
			formate: ['icon', 'quadrat']
		},
		{
			id: 'kreidetafel',
			name: 'Kreidetafel',
			farbgruppe: 'pastellkreide',
			formate: ['icon', 'quadrat']
		},
		{
			id: 'bunt',
			name: 'Bunt',
			farbgruppe: 'bunt',
			allgemeine_farbgruppen: false,
			formate: ['icon', 'quadrat']
		},
		{
			id: 'nachhaltigkeit',
			name: 'Nachhaltigkeit',
			farbgruppe: 'sdg',
			allgemeine_farbgruppen: false,
			eigene_miniatur: true,
			formate: ['icon', 'quadrat'],
			motive: ['windkraft']
		}
	],
	farbgruppen: [
		{
			id: 'pastellkreide',
			name: 'Pastellkreide',
			wirkung: 'hell, freundlich, ruhig',
			standard: 'leben-und-wohnen',
			toene: {
				'leben-und-wohnen': { grund: '#C99880', tinte: '#FFFFFF' },
				'sdg-7': { grund: '#C0A66C', tinte: '#FFFFFF' },
				'sdg-13': { grund: '#7E9A6F', tinte: '#FFFFFF' }
			},
			zuordnung: { sdg: { '7': 'sdg-7', '13': 'sdg-13' } }
		},
		{
			id: 'klar',
			name: 'Klar',
			wirkung: 'hell, sachlich, gut lesbar',
			standard: 'leben-und-wohnen',
			toene: {
				'leben-und-wohnen': { grund: '#F4EBE7', tinte: '#4C3124' },
				'sdg-7': { grund: '#F2EFE6', name: 'SDG 7', tinte: '#4A3F24' }
			},
			zuordnung: { sdg: { '7': 'sdg-7' } }
		},
		{
			id: 'bunt',
			name: 'Bunt',
			wirkung: 'die Farben des Sets Bunt',
			bilderset: 'bunt',
			standard: 'gruen',
			toene: {
				gruen: { grund: '#2E7D32', tinte: '#FFFFFF', farben: { akzent: '#FFC107' } }
			},
			zuordnung: { sdg: {} }
		},
		{
			id: 'sdg',
			name: 'Nachhaltigkeitsziele',
			wirkung: 'die Farben der Ziele',
			bilderset: 'nachhaltigkeit',
			standard: 'ziel-13',
			toene: {
				'ziel-7': { grund: '#FCC30B', tinte: '#FFFFFF' },
				'ziel-13': { grund: '#3F7E44', tinte: '#FFFFFF' }
			},
			zuordnung: { sdg: { '7': 'ziel-7', '13': 'ziel-13' } },
			sdg_vorrang: true
		}
	],
	motive: [
		{
			id: 'windkraft',
			hintergrund: 'land',
			bausteine: ['windrad', 'windrad'],
			titel: ['Windkraft'],
			bewegt: true
		},
		{
			id: 'solar',
			hintergrund: 'land',
			bausteine: ['solar'],
			titel: ['Photovoltaik'],
			bewegt: false
		}
	],
	vorlagen: [{ guid: '667a82e7-1b38-478f-8f17-b70442dabb3d', motiv: 'windkraft', sets: ['sdg'] }]
};
