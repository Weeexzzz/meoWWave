const assert=require('node:assert/strict');
const {wear,outfit}=require('../web/rewards/catalog.js');

(async()=>{
  const {clothes}=await import('../web/plus/wardrobe.mjs');
  const {Box3}=await import('../web/assets/vinyl/three.mjs');
  function bounds(id,fit){
    const piece=clothes(id,fit);
    const box=new Box3().setFromObject(piece,true);
    assert.ok(!box.isEmpty()&&[...box.min.toArray(),...box.max.toArray()].every(Number.isFinite),id);
    return box;
  }
  for(const slot of ['head','face','neck','back']){
    const ids=Object.keys(wear).filter(id=>wear[id].slot===slot);
    assert.equal(ids.length,15,slot);
    for(const id of ids){
      const base=bounds(id,{});
      for(const palette of ['black','white','sand','berry','sage']){
        assert.ok(base.equals(bounds(id,{palette})),id+' changed shape with '+palette);
      }
      if(slot==='back')bounds(id,{ride:true});
    }
  }
  assert.deepEqual(outfit({palette:'berry',fur:'black'}),{fur:'black'});
  assert.deepEqual(outfit({head:'headphones',neck:'backpack'}),{neck:'headphones',back:'backpack'});
  assert.deepEqual(outfit({head:'horns',back:'cape'}),{back:'cape'});
  assert.ok(bounds('wings',{}).max.x>4);
  assert.ok(clothes('halo').children.some(m=>m.material.transparent));
  assert.equal(clothes('constructor').children.length,0);
  const {rides,vehicle}=await import('../web/plus/world.mjs');
  for(const [id,seat] of Object.entries(rides)){
    const model=vehicle(id);
    const box=new Box3().setFromObject(model,true);
    assert.ok(box.min.y<seat.seat && seat.seat<=box.max.y+.1,id);
    if(id==='snail'){
      const spheres=model.children.filter(m=>m.geometry.type==='SphereGeometry');
      const shell=spheres.find(m=>m.scale.y>1.4);
      const eyes=spheres.filter(m=>m.position.y>2.3);
      assert.equal(eyes.length,6);
      const halfLength=1.5*seat.scale;
      assert.ok(seat.z-halfLength>new Box3().setFromObject(shell,true).max.z);
      assert.ok(eyes.every(m=>m.position.z>seat.z+halfLength));
    }
  }
  console.log(Object.keys(rides).length+' vehicles, snail saddle and legacy outfit compatibility OK');
  console.log(Object.keys(wear).length+' wardrobe models, slot counts, migration, wings and halo OK');
})().catch(err=>{console.error(err);process.exitCode=1});
