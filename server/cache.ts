import * as RedisLib from 'redis';
import { promisifyAll } from 'bluebird';

promisifyAll(RedisLib.RedisClient.prototype);
promisifyAll(RedisLib.Multi.prototype);

const redis: any = RedisLib.createClient();

redis.on('error', (err) => console.error('Redis Error:', err));

/* TODO: Need to setup expiry -- 'EX', 24 * 60 * 60 doesn't work with hmset */

export const set = async (key: string, value: any) => {
  try {
    return await redis.setAsync(key, JSON.stringify(value));
  } catch (e) {
    console.error('Redis Set Error:', e);
  }
};

export const get = async (key: string) => {
  try {
    return JSON.parse(await redis.getAsync(key));
  } catch (e) {
    console.error('Redis Get Error:', e);
  }
};
