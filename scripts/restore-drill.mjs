import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = promisify(execFile);
export async function verifyRestore(connection) {
  const source = connection.name;
  assert.match(source,/^scribeway_smoke_[a-f0-9]{32}$/);
  assert.equal(connection.host,'127.0.0.1');
  const target = source+'_restored';
  const local = 'mongodb://127.0.0.1:'+connection.port;
  const directory = await mkdtemp(join(tmpdir(),'scribeway-restore-'));
  const archive = join(directory,'fixture.archive');
  const tool = name => process.env.MONGO_TOOLS_DIR ? join(process.env.MONGO_TOOLS_DIR,name+(process.platform==='win32'?'.exe':'')) : name;
  const restored = connection.client.db(target);
  assert.equal((await restored.listCollections().toArray()).length,0);
  try {
    await run(tool('mongodump'),['--uri',local+'/'+source,'--archive='+archive,'--gzip']);
    await run(tool('mongorestore'),['--uri',local,'--archive='+archive,'--gzip','--nsFrom',source+'.*','--nsTo',target+'.*','--stopOnError']);
    for(const { name } of await connection.db.listCollections().toArray()) {
      assert.deepEqual(await restored.collection(name).find().sort({_id:1}).toArray(),
        await connection.db.collection(name).find().sort({_id:1}).toArray());
      assert.deepEqual((await restored.collection(name).indexes()).map(i=>i.name).sort(),
        (await connection.db.collection(name).indexes()).map(i=>i.name).sort());
    }
    console.log('Restored isolated MongoDB archive and verified documents and index names.');
  } finally {
    await restored.dropDatabase();
    await unlink(archive).catch(error=>{if(error.code!=='ENOENT') throw error;});
    await rmdir(directory);
  }
}
