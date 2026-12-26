import { combineReducers, configureStore } from "@reduxjs/toolkit";
import userReducer from './user/userSlice'
import postReducer from "./post/postSlice";
import dashboardReducer from "./dashboard/dashboardSlice";
import persistReducer from "redux-persist/es/persistReducer";
import storage from "redux-persist/es/storage";
import { persistStore } from "redux-persist";



const rootReducer = combineReducers({
    user:userReducer,
    post: postReducer, 
    dashboard: dashboardReducer,

})

const persistConfig = {
    key: 'root',
    storage,
    whitelist: ['user'],
    // Leave the key out entirely. An undefined user would replace the default state.
    migrate: async state => state?._persist?.version === 2 && state.user ? { user: state.user } : undefined,
    version:2
}

const persistedReducer = persistReducer(persistConfig,rootReducer)

export const store = configureStore({
    reducer:persistedReducer,
    middleware:(getDefaultMiddleware)=>
    getDefaultMiddleware({serializableCheck:false})
})

export const persistor = persistStore(store)