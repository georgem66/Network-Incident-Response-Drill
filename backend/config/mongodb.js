const mongoose = require('mongoose');

const connectMongoDB = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/incidents';
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log('MongoDB connected successfully');
};

mongoose.connection.on('connected', () => {
  console.log('Mongoose connected to MongoDB');
});
mongoose.connection.on('error', (err) => {
  console.error('Mongoose connection error:', err);
});
mongoose.connection.on('disconnected', () => {
  console.log('Mongoose disconnected');
});

module.exports = { mongoose, connectMongoDB };
