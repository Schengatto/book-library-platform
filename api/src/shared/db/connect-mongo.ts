import mongoose, { type Connection } from "mongoose";

export async function connectMongo(url: string): Promise<Connection> {
  return mongoose.createConnection(url, { autoIndex: false }).asPromise();
}
