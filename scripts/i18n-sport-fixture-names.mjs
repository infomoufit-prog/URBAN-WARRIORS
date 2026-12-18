// Fictional athlete/event names are content, not system copy; scope by file and exact spelling.
const sportFixtureNames=new Map([
 ['web/js/modules/sport-examples.js',new Set(['Lucía «La Costa» Vega','Álex «Norte» Vidal','Samira «Punto Sur» León'])],
 ['web/js/modules/sport-directory.js',new Set(['Iván Pons','Marcos Durán','Open Demo Mediterráneo'])]
]);
// The three reviewed names are repeated in the private teaching guide.
sportFixtureNames.set('web/js/modules/sport-card-guide-model.js',sportFixtureNames.get('web/js/modules/sport-examples.js'));
export const isSportFixtureName=(file,text)=>sportFixtureNames.get(file)?.has(text)===true;
