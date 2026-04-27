import mongoose, { Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IAnalysisHistoryEntry {
  analysisId: mongoose.Types.ObjectId;
  url: string;
  platform: string;
  cachedAt: string;
  /** Comment cap used for this analysis (defaults to 500 for legacy entries). */
  maxComments?: number;
}

export interface IUser {
  _id: mongoose.Types.ObjectId;
  email: string;
  name: string;
  password: string;
  analysisHistory: IAnalysisHistoryEntry[];
  createdAt: Date;
}

const AnalysisHistoryEntrySchema = new Schema<IAnalysisHistoryEntry>(
  {
    analysisId: { type: Schema.Types.ObjectId, ref: 'Analysis', required: true },
    url: { type: String, required: true },
    platform: { type: String, required: true },
    cachedAt: { type: String, required: true },
    maxComments: { type: Number, required: false },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    password: { type: String, required: true, select: false },
    analysisHistory: { type: [AnalysisHistoryEntrySchema], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

UserSchema.methods.comparePassword = async function (candidate: string): Promise<boolean> {
  return bcrypt.compare(candidate, this.password);
};

export const User = mongoose.model<IUser>('User', UserSchema);
