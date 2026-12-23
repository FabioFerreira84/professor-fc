import type { DataPack } from '../engine/types';
import { loadCustomDataPacks } from './dataPackCodec';
import { DEFAULT_DATA_PACK } from './defaultPack';

export const ENGLAND_DATA_PACK: DataPack = {
  id: 'liga-raiz-en-v1',
  name: 'Liga Britânica Raiz (1ª & 2ª Div.)',
  version: '1.0.0',
  clubs: [
    // 1ª Divisão (16)
    { id: 'en-city-sky', name: 'Manchester Harbor FC', shortName: 'MHF', division: 1, primaryColor: '#6cabdd', secondaryColor: '#1c2c5b', accentColor: '#ffffff', crestPattern: 'circle', tier: 1, fanbase: 92 },
    { id: 'en-north-red', name: 'North London Gunners', shortName: 'NLG', division: 1, primaryColor: '#ef0107', secondaryColor: '#ffffff', accentColor: '#f5c542', crestPattern: 'sash', tier: 1, fanbase: 93 },
    { id: 'en-mersey-red', name: 'Merseyside Red FC', shortName: 'MRD', division: 1, primaryColor: '#c8102e', secondaryColor: '#ffffff', accentColor: '#00b2a9', crestPattern: 'star', tier: 1, fanbase: 94 },
    { id: 'en-west-blue', name: 'West Bridge Blue', shortName: 'WBB', division: 1, primaryColor: '#034694', secondaryColor: '#ffffff', accentColor: '#dba111', crestPattern: 'circle', tier: 1, fanbase: 89 },
    { id: 'en-old-devils', name: 'Trafford United FC', shortName: 'TRF', division: 1, primaryColor: '#da291c', secondaryColor: '#111111', accentColor: '#fbe122', crestPattern: 'halves', tier: 2, fanbase: 95 },
    { id: 'en-white-lily', name: 'Lilywhite Spurs', shortName: 'LWS', division: 1, primaryColor: '#ffffff', secondaryColor: '#132257', crestPattern: 'stripes-v', tier: 2, fanbase: 84 },
    { id: 'en-tyne-mag', name: 'Tyneside Black & White', shortName: 'TYN', division: 1, primaryColor: '#111111', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 2, fanbase: 82 },
    { id: 'en-claret-villa', name: 'Midlands Claret AC', shortName: 'MCL', division: 1, primaryColor: '#670e36', secondaryColor: '#95bfe5', crestPattern: 'halves', tier: 2, fanbase: 80 },
    { id: 'en-east-iron', name: 'Thames Iron FC', shortName: 'THI', division: 1, primaryColor: '#7a263a', secondaryColor: '#1bb1e7', crestPattern: 'diamond', tier: 3, fanbase: 78 },
    { id: 'en-south-gull', name: 'Sussex Seagulls', shortName: 'SUS', division: 1, primaryColor: '#0057b8', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 3, fanbase: 70 },
    { id: 'en-mersey-blue', name: 'Royal Dock Blues', shortName: 'RDB', division: 1, primaryColor: '#003399', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 3, fanbase: 77 },
    { id: 'en-black-wolf', name: 'Black Country Wolves', shortName: 'BCW', division: 1, primaryColor: '#fdb913', secondaryColor: '#231f20', crestPattern: 'diamond', tier: 3, fanbase: 73 },
    { id: 'en-south-palace', name: 'South London Eagles', shortName: 'SLE', division: 1, primaryColor: '#1b458f', secondaryColor: '#c4122e', crestPattern: 'stripes-v', tier: 4, fanbase: 68 },
    { id: 'en-cottage-white', name: 'Riverbank Whites', shortName: 'RBW', division: 1, primaryColor: '#ffffff', secondaryColor: '#111111', accentColor: '#cc0000', crestPattern: 'sash', tier: 4, fanbase: 64 },
    { id: 'en-sherwood-red', name: 'Sherwood Forest FC', shortName: 'SHF', division: 1, primaryColor: '#dd0000', secondaryColor: '#ffffff', crestPattern: 'star', tier: 4, fanbase: 72 },
    { id: 'en-west-bees', name: 'Westside Bees FC', shortName: 'WBF', division: 1, primaryColor: '#e30613', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 58 },

    // 2ª Divisão (16)
    { id: 'en-york-white', name: 'Yorkshire Rose FC', shortName: 'YRK', division: 2, primaryColor: '#ffffff', secondaryColor: '#1d428a', accentColor: '#ffcd00', crestPattern: 'circle', tier: 3, fanbase: 76 },
    { id: 'en-fox-city', name: 'East Midlands Foxes', shortName: 'EMF', division: 2, primaryColor: '#003090', secondaryColor: '#ffffff', accentColor: '#fdbe11', crestPattern: 'circle', tier: 3, fanbase: 71 },
    { id: 'en-south-saints', name: 'Solent Saints FC', shortName: 'SOL', division: 2, primaryColor: '#d71920', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 3, fanbase: 67 },
    { id: 'en-wear-cats', name: 'Wearside Red & White', shortName: 'WRW', division: 2, primaryColor: '#eb172b', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 3, fanbase: 70 },
    { id: 'en-canary-east', name: 'Norfolk Canaries', shortName: 'NFK', division: 2, primaryColor: '#00a650', secondaryColor: '#fff200', crestPattern: 'halves', tier: 3, fanbase: 63 },
    { id: 'en-steel-blades', name: 'Steel City Blades', shortName: 'SCB', division: 2, primaryColor: '#ee2737', secondaryColor: '#ffffff', accentColor: '#111111', crestPattern: 'stripes-v', tier: 4, fanbase: 64 },
    { id: 'en-lancs-claret', name: 'Lancashire Claret', shortName: 'LNC', division: 2, primaryColor: '#6c1d45', secondaryColor: '#99d6ea', crestPattern: 'diamond', tier: 4, fanbase: 60 },
    { id: 'en-west-baggies', name: 'Albion Throstles', shortName: 'ALB', division: 2, primaryColor: '#122f67', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 61 },
    { id: 'en-tees-boro', name: 'Teesside Reds', shortName: 'TEE', division: 2, primaryColor: '#e11b22', secondaryColor: '#ffffff', crestPattern: 'stripes-h', tier: 4, fanbase: 58 },
    { id: 'en-sky-cov', name: 'Coventry Sky Blues', shortName: 'CSB', division: 2, primaryColor: '#27a9e1', secondaryColor: '#ffffff', crestPattern: 'sash', tier: 4, fanbase: 57 },
    { id: 'en-bristol-robin', name: 'Avon Robins FC', shortName: 'AVN', division: 2, primaryColor: '#e21a23', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 4, fanbase: 54 },
    { id: 'en-potter-red', name: 'Potteries Athletic', shortName: 'POT', division: 2, primaryColor: '#e03a3e', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 56 },
    { id: 'en-wales-swan', name: 'Bay Swans SC', shortName: 'BYS', division: 2, primaryColor: '#ffffff', secondaryColor: '#111111', crestPattern: 'star', tier: 4, fanbase: 52 },
    { id: 'en-wales-blue', name: 'Severn Bluebirds', shortName: 'SVB', division: 2, primaryColor: '#0070b5', secondaryColor: '#ffffff', crestPattern: 'diamond', tier: 4, fanbase: 55 },
    { id: 'en-hornets-yellow', name: 'Herts Hornets FC', shortName: 'HHO', division: 2, primaryColor: '#fbee23', secondaryColor: '#111111', accentColor: '#ed2127', crestPattern: 'tricolor', tier: 4, fanbase: 51 },
    { id: 'en-dock-lions', name: 'South Dock Lions', shortName: 'SDL', division: 2, primaryColor: '#001d5e', secondaryColor: '#ffffff', crestPattern: 'sash', tier: 4, fanbase: 50 },
  ],
};

export const SPAIN_DATA_PACK: DataPack = {
  id: 'liga-raiz-es-v1',
  name: 'Liga Ibérica Raiz (1ª & 2ª Div.)',
  version: '1.0.0',
  clubs: [
    // 1ª Divisão (16)
    { id: 'es-real-castela', name: 'Real Castela CF', shortName: 'RCA', division: 1, primaryColor: '#ffffff', secondaryColor: '#1d3c78', accentColor: '#f5c542', crestPattern: 'circle', tier: 1, fanbase: 96 },
    { id: 'es-catalunha-fc', name: 'Atlético Catalunha', shortName: 'CAT', division: 1, primaryColor: '#a50044', secondaryColor: '#004d98', accentColor: '#edbb00', crestPattern: 'stripes-v', tier: 1, fanbase: 95 },
    { id: 'es-madri-colcho', name: 'Estrela de Madri', shortName: 'EMA', division: 1, primaryColor: '#cb3524', secondaryColor: '#ffffff', accentColor: '#1b365d', crestPattern: 'stripes-v', tier: 1, fanbase: 89 },
    { id: 'es-basco-leoes', name: 'Leões do Norte AC', shortName: 'LDN', division: 1, primaryColor: '#ee2523', secondaryColor: '#ffffff', accentColor: '#111111', crestPattern: 'stripes-v', tier: 1, fanbase: 84 },
    { id: 'es-donostia-azul', name: 'Real Donostia', shortName: 'RDO', division: 1, primaryColor: '#0067b1', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 2, fanbase: 79 },
    { id: 'es-submarino-am', name: 'Castellón Dourado', shortName: 'CAS', division: 1, primaryColor: '#ffe667', secondaryColor: '#005187', crestPattern: 'circle', tier: 2, fanbase: 74 },
    { id: 'es-sevilha-ouro', name: 'Sevilha Dourada FC', shortName: 'SEV', division: 1, primaryColor: '#ffffff', secondaryColor: '#d4002a', crestPattern: 'sash', tier: 2, fanbase: 82 },
    { id: 'es-verde-triana', name: 'Real Triana Verde', shortName: 'RTV', division: 1, primaryColor: '#00954c', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 2, fanbase: 83 },
    { id: 'es-valencia-sul', name: 'Valência do Sul CF', shortName: 'VSU', division: 1, primaryColor: '#ffffff', secondaryColor: '#111111', accentColor: '#f26522', crestPattern: 'halves', tier: 3, fanbase: 81 },
    { id: 'es-girona-rubro', name: 'Costa Brava FC', shortName: 'CBR', division: 1, primaryColor: '#cd2534', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 3, fanbase: 68 },
    { id: 'es-galiza-celeste', name: 'Ria Celeste CF', shortName: 'RCE', division: 1, primaryColor: '#8ac3ee', secondaryColor: '#ffffff', crestPattern: 'sash', tier: 3, fanbase: 72 },
    { id: 'es-navarra-roja', name: 'Pamplona Roja CA', shortName: 'PAM', division: 1, primaryColor: '#d91a21', secondaryColor: '#0a346f', crestPattern: 'halves', tier: 3, fanbase: 69 },
    { id: 'es-palma-ilha', name: 'Ilha Dourada RCD', shortName: 'ILD', division: 1, primaryColor: '#e20613', secondaryColor: '#111111', crestPattern: 'diamond', tier: 4, fanbase: 64 },
    { id: 'es-valle-raio', name: 'Raio do Vale FC', shortName: 'RDV', division: 1, primaryColor: '#ffffff', secondaryColor: '#e51b23', crestPattern: 'sash', tier: 4, fanbase: 65 },
    { id: 'es-sul-azul', name: 'Getafe Sul CF', shortName: 'GSU', division: 1, primaryColor: '#005999', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 4, fanbase: 58 },
    { id: 'es-canarias-sol', name: 'Palmas do Sol UD', shortName: 'PSO', division: 1, primaryColor: '#ffe400', secondaryColor: '#00519e', crestPattern: 'halves', tier: 4, fanbase: 66 },

    // 2ª Divisão (16)
    { id: 'es-barna-azul', name: 'Pericos Catalães', shortName: 'PER', division: 2, primaryColor: '#007fc8', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 3, fanbase: 72 },
    { id: 'es-andaluz-gran', name: 'Serra Nevada CF', shortName: 'SNE', division: 2, primaryColor: '#a61b2b', secondaryColor: '#ffffff', crestPattern: 'stripes-h', tier: 3, fanbase: 63 },
    { id: 'es-castela-violeta', name: 'Real Pisuerga', shortName: 'RPI', division: 2, primaryColor: '#5b2c82', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 3, fanbase: 64 },
    { id: 'es-aragon-leao', name: 'Aragão Real FC', shortName: 'ARA', division: 2, primaryColor: '#ffffff', secondaryColor: '#00529f', crestPattern: 'sash', tier: 3, fanbase: 70 },
    { id: 'es-asturias-azul', name: 'Astúrias Real CF', shortName: 'AST', division: 2, primaryColor: '#004b93', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 3, fanbase: 65 },
    { id: 'es-asturias-rubro', name: 'Costa Verde Gijón', shortName: 'CVG', division: 2, primaryColor: '#d91a21', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 64 },
    { id: 'es-galiza-mar', name: 'Corunha do Mar RC', shortName: 'COR', division: 2, primaryColor: '#0055a4', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 69 },
    { id: 'es-cadiz-ouro', name: 'Baía Dourada CF', shortName: 'BDO', division: 2, primaryColor: '#f7d117', secondaryColor: '#0047ab', crestPattern: 'halves', tier: 4, fanbase: 62 },
    { id: 'es-levante-mar', name: 'Levante Azulgrana', shortName: 'LEV', division: 2, primaryColor: '#004d98', secondaryColor: '#a50044', crestPattern: 'stripes-v', tier: 4, fanbase: 60 },
    { id: 'es-almeria-sol', name: 'Almería Rubro UD', shortName: 'ALM', division: 2, primaryColor: '#ee1c25', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 57 },
    { id: 'es-elche-palma', name: 'Palmeiral CF', shortName: 'PAL', division: 2, primaryColor: '#ffffff', secondaryColor: '#007a3d', crestPattern: 'stripes-h', tier: 4, fanbase: 58 },
    { id: 'es-cantabria-verde', name: 'Santander Verde', shortName: 'SAN', division: 2, primaryColor: '#008c45', secondaryColor: '#ffffff', accentColor: '#111111', crestPattern: 'tricolor', tier: 4, fanbase: 60 },
    { id: 'es-eibar-armeiro', name: 'Armeiros do Vale', shortName: 'ARM', division: 2, primaryColor: '#004e98', secondaryColor: '#a50034', crestPattern: 'stripes-v', tier: 4, fanbase: 52 },
    { id: 'es-malaga-costa', name: 'Costa do Sol CF', shortName: 'CSO', division: 2, primaryColor: '#009fe3', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 68 },
    { id: 'es-tenerife-ilha', name: 'Vulcão Azul CD', shortName: 'VUL', division: 2, primaryColor: '#0055a4', secondaryColor: '#ffffff', crestPattern: 'diamond', tier: 4, fanbase: 59 },
    { id: 'es-burgos-torre', name: 'Castelo Branco CF', shortName: 'CBR2', division: 2, primaryColor: '#ffffff', secondaryColor: '#111111', crestPattern: 'star', tier: 4, fanbase: 50 },
  ],
};

export const AVAILABLE_DATA_PACKS: DataPack[] = [
  DEFAULT_DATA_PACK,
  ENGLAND_DATA_PACK,
  SPAIN_DATA_PACK,
];

export function getAllDataPacks(): DataPack[] {
  return [...AVAILABLE_DATA_PACKS, ...loadCustomDataPacks()];
}

export function getDataPackById(packId?: string): DataPack {
  return getAllDataPacks().find((p) => p.id === packId) ?? DEFAULT_DATA_PACK;
}
