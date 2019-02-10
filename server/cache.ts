import * as RedisLib from 'redis';
import { promisifyAll } from 'bluebird';

promisifyAll(RedisLib.RedisClient.prototype);
promisifyAll(RedisLib.Multi.prototype);

const redis: any = RedisLib.createClient();

redis.on('error', (err) => console.error('Redis Error:', err));

/* TODO: Need to setup expiry -- 'EX', 24 * 60 * 60 doesn't work with hmset */

export const set = async (key: string, ...params: any) => {
  try {
    if (params.length === 1) {
      if (params instanceof Object) {
        return await redis.hmsetAsync(key, ...params);
      } else {
        return await redis.setAsync(key, ...params);
      }
    }
  } catch (e) {
    console.error('Redis Set Error:', e);
  }
};

export const get = async (key: string, ...params: any) => {
  try {
    return await redis.hgetallAsync(key, ...params);
  } catch (e) {
    console.error('Redis Get Error:', e);
  }
};
