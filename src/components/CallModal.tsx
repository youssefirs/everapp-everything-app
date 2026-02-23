"use client";

import { useState, useRef, useEffect } from "react";
import { Mic, MicOff, Video, VideoOff, PhoneOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import "./CallModal.css";

interface CallModalProps {
    channelId: string;
    isOpen: boolean;
    onClose: () => void;
    userId: string;
}

export default function CallModal({ channelId, isOpen, onClose, userId }: CallModalProps) {
    const [isMuted, setIsMuted] = useState(false);
    const [isVideoOff, setIsVideoOff] = useState(false);

    const localVideoRef = useRef<HTMLVideoElement>(null);
    const remoteVideoRef = useRef<HTMLVideoElement>(null);
    const peerConnection = useRef<RTCPeerConnection | null>(null);
    const localStream = useRef<MediaStream | null>(null);

    const supabase = createClient();

    useEffect(() => {
        if (!isOpen) {
            // Clean up resources when modal closes
            localStream.current?.getTracks().forEach(track => track.stop());
            peerConnection.current?.close();
            return;
        }

        const initCall = async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                localStream.current = stream;

                if (localVideoRef.current) {
                    localVideoRef.current.srcObject = stream;
                }

                // Initialize WebRTC
                const pc = new RTCPeerConnection({
                    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
                });
                peerConnection.current = pc;

                stream.getTracks().forEach(track => pc.addTrack(track, stream));

                pc.ontrack = (event) => {
                    if (remoteVideoRef.current) {
                        remoteVideoRef.current.srcObject = event.streams[0];
                    }
                };

                // Supabase Broadcast for Signaling
                const signalingChannel = supabase.channel(`webrtc:${channelId}`);

                pc.onicecandidate = (event) => {
                    if (event.candidate) {
                        signalingChannel.send({
                            type: "broadcast",
                            event: "ice-candidate",
                            payload: { candidate: event.candidate, senderId: userId }
                        });
                    }
                };

                signalingChannel
                    .on("broadcast", { event: "ice-candidate" }, ({ payload }) => {
                        if (payload.senderId !== userId && peerConnection.current) {
                            peerConnection.current.addIceCandidate(new RTCIceCandidate(payload.candidate));
                        }
                    })
                    .on("broadcast", { event: "offer" }, async ({ payload }) => {
                        if (payload.senderId !== userId && peerConnection.current) {
                            await peerConnection.current.setRemoteDescription(new RTCSessionDescription(payload.offer));
                            const answer = await peerConnection.current.createAnswer();
                            await peerConnection.current.setLocalDescription(answer);
                            signalingChannel.send({
                                type: "broadcast",
                                event: "answer",
                                payload: { answer, senderId: userId }
                            });
                        }
                    })
                    .on("broadcast", { event: "answer" }, async ({ payload }) => {
                        if (payload.senderId !== userId && peerConnection.current) {
                            await peerConnection.current.setRemoteDescription(new RTCSessionDescription(payload.answer));
                        }
                    })
                    .subscribe(async (status) => {
                        if (status === 'SUBSCRIBED') {
                            // Initiator simplistic logic: if we joined, create offer
                            const offer = await pc.createOffer();
                            await pc.setLocalDescription(offer);
                            signalingChannel.send({
                                type: "broadcast",
                                event: "offer",
                                payload: { offer, senderId: userId }
                            });
                        }
                    });

            } catch (err) {
                console.error("Failed to access media devices.", err);
            }
        };

        initCall();
    }, [isOpen, channelId, userId]);

    const toggleMute = () => {
        if (localStream.current) {
            localStream.current.getAudioTracks().forEach(track => {
                track.enabled = !track.enabled;
            });
            setIsMuted(!isMuted);
        }
    };

    const toggleVideo = () => {
        if (localStream.current) {
            localStream.current.getVideoTracks().forEach(track => {
                track.enabled = !track.enabled;
            });
            setIsVideoOff(!isVideoOff);
        }
    };

    const endCall = () => {
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="call-modal-overlay">
            <div className="call-modal-content">
                <div className="video-grid">
                    <div className="video-container local">
                        <video ref={localVideoRef} autoPlay playsInline muted />
                        <span className="video-label">You</span>
                    </div>
                    <div className="video-container remote">
                        <video ref={remoteVideoRef} autoPlay playsInline />
                        <span className="video-label">Remote Peer</span>
                    </div>
                </div>

                <div className="call-controls">
                    <button className={`control-btn ${isMuted ? 'danger' : ''}`} onClick={toggleMute}>
                        {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
                    </button>
                    <button className={`control-btn ${isVideoOff ? 'danger' : ''}`} onClick={toggleVideo}>
                        {isVideoOff ? <VideoOff size={24} /> : <Video size={24} />}
                    </button>
                    <button className="control-btn end-call" onClick={endCall}>
                        <PhoneOff size={24} />
                    </button>
                </div>
            </div>
        </div>
    );
}
