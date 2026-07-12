import React, { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import Layout from "./components/Layout";
import NovaaDriveAuth from "./pages/NovaaDriveAuth";
import Dashboard from "./pages/Dashboard";
import FileManager from "./pages/FileManager";
import Photos from "./pages/Photos";
import Music from "./pages/Music";
import Sharing from "./pages/Sharing";
import Trash from "./pages/Trash";
import Profile from "./pages/Profile";
import Plans from "./pages/Plans";
import HiddenFiles from "./pages/HiddenFiles";
import Notes from "./pages/Notes";
import Todos from "./pages/Todos";
import CalendarPage from "./pages/Calendar";
import RemindersPage from "./pages/Reminders";
import Enterprise from "./pages/Enterprise";

function AppContent() {
  const { user, loading } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [externalFiles, setExternalFiles] = useState<FileList | null>(null);
  
  // Storage Quotas Refresh Triggers
  const [storageRefreshKey, setStorageRefreshKey] = useState(0);
  const handleRefreshStorage = () => setStorageRefreshKey(prev => prev + 1);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-amber-500 border-t-transparent" />
          <p className="text-xs font-semibold text-zinc-550 dark:text-zinc-400">Loading Bala Drive workspace...</p>
        </div>
      </div>
    );
  }

  // Redirect to shared landing page if token is present in the URL, even if user is not logged in!
  const hasSharedToken = window.location.search.includes("token=");

  if (!user && !hasSharedToken) {
    return <NovaaDriveAuth />;
  }

  return (
    <BrowserRouter>
      <Layout
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onFilesDropped={(files) => {
          setExternalFiles(files);
          // Auto route to My Files folder to let them view uploads progress
          window.history.pushState(null, "", "/files");
        }}
        storageRefreshKey={storageRefreshKey}
      >
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route 
            path="/files" 
            element={
              <FileManager 
                searchQuery={searchQuery} 
                externalFilesToUpload={externalFiles}
                onClearExternalFiles={() => setExternalFiles(null)}
              />
            } 
          />
          <Route path="/photos" element={<Photos />} />
          <Route path="/music" element={<Music />} />
          <Route path="/sharing" element={<Sharing />} />
          <Route 
            path="/trash" 
            element={<Trash onRefreshStorage={handleRefreshStorage} />} 
          />
          <Route 
            path="/plans" 
            element={<Plans onRefreshStorage={handleRefreshStorage} />} 
          />
          <Route 
            path="/hidden" 
            element={<HiddenFiles />} 
          />
          <Route 
            path="/profile" 
            element={<Profile storageRefreshKey={storageRefreshKey} />} 
          />
          <Route path="/notes" element={<Notes />} />
          <Route path="/todos" element={<Todos />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/reminders" element={<RemindersPage />} />
          <Route path="/enterprise" element={<Enterprise />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}