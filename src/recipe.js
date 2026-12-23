'use strict';
globalThis.Meridian = {};
(() => {
  const defaults = {
    version: 1, name: 'Seabright', textureId: 'meridian-seabright',
    preset: 'temperate', seed: 48271, weatherSeed: 13709, citySeed: 7682,
    scale: 50, relief: 57, water: 64, liquid: 'water', warmth: 51, moisture: 54,
    ice: 14, crust: 0, craters: 0, volcanism: 0, settlement: 68, cities: 0.92,
    clouds: 44, haze: 58, tint: '#4295ed', cloudSpeed: 0.25,
    bands: 14, wind: 1.6, shear: 65, storms: 78, gasPalette: 'amber',
    rings: false, ringSeed: 1014, style: 'banded', material: 'frost', inner: 1.24, outer: 2.12,
    opacity: 82, tilt: 23, roll: -17,
    longitude: 30, latitude: 12, light: -55, elevation: 22, spin: 1.6
  };
  const dry = {water:0, moisture:9, ice:0, settlement:0, warmth:77};
  const rock = {...dry, craters:75, haze:0, clouds:0, tint:'#a59f99', relief:64};
  const frozen = {...dry, warmth:8, crust:92, haze:23, tint:'#82c9f8', clouds:5, relief:35};
  const giant = {...dry, warmth:30, relief:0, haze:18, tint:'#ebbb81', clouds:0, latitude:0};
  const presets = {
    temperate: ['Temperate', 'temperate', {}],
    ocean: ['Ocean', 'ocean', {water:94, moisture:80, clouds:54, ice:7, haze:64, tint:'#36a4ff', settlement:28}],
    arid: ['Arid', 'arid', {...dry, clouds:12, haze:19, tint:'#ff9c54', relief:70}],
    venus: ['Venus-like', 'arid', {...dry, warmth:98, clouds:95, haze:91, tint:'#ffd285', volcanism:20}],
    lava: ['Volcanic', 'arid', {...dry, water:18, liquid:'lava', volcanism:87, warmth:100, haze:32, tint:'#ff5625', clouds:18, relief:82}],
    rock: ['Airless rock', 'rock', rock],
    ice: ['Ice world', 'ice', frozen],
    gas: ['Gas giant', 'gas', giant],
    blue: ['Ice giant', 'gas', {...giant, gasPalette:'azure', tint:'#60ddfa', bands:10, storms:51, wind:2.1}],
    moon: ['Rocky moon', 'rock', {...rock, craters:95, scale:32}],
    frost: ['Ice moon', 'ice', {...frozen, haze:0, clouds:0, craters:21, crust:100}],
    titan: ['Titan-like moon', 'ice', {...frozen, liquid:'methane', water:12, crust:67, haze:83, tint:'#ffac43', clouds:66, warmth:16}],
    ecumenopolis: ['Ecumenopolis','temperate',{water:3,relief:21,ice:0,clouds:13,haze:35,tint:'#86b8f5',settlement:100,extent:96,power:83,accent:'#ffbd65'}],
    shattered: ['Shattered','rock',{...rock,craters:22,haze:11,tint:'#ff6226',extent:68,power:93,accent:'#ff5117',debris:76}],
    toxic: ['Toxic','arid',{...dry,water:42,liquid:'acid',haze:66,clouds:61,tint:'#c0e454',extent:77,power:52,accent:'#e2ff53'}],
    crystal: ['Crystal','rock',{...rock,craters:0,haze:29,tint:'#aa8aff',extent:67,power:78,accent:'#8af5ff'}],
    luminous: ['Bioluminescent','temperate',{water:59,moisture:88,ice:4,clouds:22,haze:42,tint:'#536cfd',settlement:0,extent:71,power:83,accent:'#1affdf'}],
    artificial: ['Artificial','rock',{...dry,clouds:0,relief:14,haze:7,tint:'#69c4ff',extent:73,power:85,accent:'#4fdfff'}],
    ruins: ['Dead civilisation','arid',{water:15,warmth:64,moisture:18,ice:3,settlement:78,cities:.78,clouds:17,haze:29,tint:'#bb9372',extent:79,power:37,accent:'#ff974d'}],
    rogue: ['Rogue','ice',{...frozen,crust:100,haze:9,clouds:4,craters:18,tint:'#7384be',extent:62,power:78,accent:'#ff7042',starlight:3}]
  };
  const limits = {
    seed:[0,2147483647], weatherSeed:[0,2147483647], citySeed:[0,2147483647], ringSeed:[0,2147483647],
    cities:[0,1], cloudSpeed:[-3,3], bands:[4,32], wind:[-6,6],
    inner:[1.05,1.9], outer:[1.2,3], tilt:[-90,90], roll:[-90,90],
    longitude:[0,360], latitude:[-90,90], light:[-180,180], elevation:[-90,90], spin:[-20,20]
  };
  const options = {preset:Object.keys(presets), liquid:['water','methane','brine','ammonia','lava','acid'],
    style:['banded','dust','filaments','broken'], material:['frost','stone','carbon','copper'],
    gasPalette:['amber','azure','jade','rose','pearl']};
  function preset(name, current = defaults) {
    const r={...defaults, ...presets[name][2], preset:name};
    for (const k of ['name','textureId','seed','weatherSeed','citySeed','longitude','light','elevation','spin',
      'rings','ringSeed','style','material','inner','outer','opacity','tilt','roll']) r[k]=current[k];
    if(current.binding)r.binding={...current.binding};
    return r;
  }
  function validate(input) {
    if (!input || input.version !== 1 || !options.preset.includes(input.preset))
      throw Error('Choose a Meridian version 1 recipe.');
    const r = preset(input.preset);
    for (const key of Object.keys(r)) {
      if (!Object.hasOwn(input,key)) throw Error('Missing recipe field: '+key);
      const v = input[key], [lo,hi]=limits[key] || [0,100];
      if (typeof v !== typeof r[key] ||
          (typeof v==='number' && (!Number.isFinite(v) || v<lo || v>hi)) ||
          (options[key] && !options[key].includes(v))) throw Error('Invalid recipe field: '+key);
      r[key]=v;
    }
    if (!r.name.trim() || r.name.length>60 || !/^[a-zA-Z0-9_-]{1,64}$/.test(r.textureId) ||
        !/^#[a-fA-F0-9]{6}$/.test(r.tint) || ('accent' in r&&!/^#[a-fA-F0-9]{6}$/.test(r.accent)) || r.inner+.04999>r.outer ||
        ![r.seed,r.weatherSeed,r.citySeed,r.ringSeed,r.bands].every(Number.isInteger))
      throw Error('Invalid name, ID, tint, seed, band count or ring radii.');
    if(input.evolution!==undefined)r.evolution=Meridian.validateEpoch(input.evolution);
    if(input.binding!==undefined)r.binding=Meridian.validateBinding(input.binding);
    return r;
  }
  const kind = r => presets[r.preset][1];
  const moon = r => ['moon','frost','titan'].includes(r.preset);
  const gas = r => kind(r)==='gas';
  const exotic=r=>!!presets[r.preset]?.[2].accent;
  const influence=r=>1-(r.evolution?.habitat??0);
  Object.assign(Meridian,{defaults,presets,preset,limits,options,validate,kind,moon,gas,exotic,influence});
})();
